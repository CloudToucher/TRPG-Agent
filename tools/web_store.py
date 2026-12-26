"""Local journal, shared OS lock, confined paths and compare-before-replace writes.

All cooperating writers (web bridge, dice tools, DM) use this lock. The journal is
durable before any projection is replaced. Recovery rolls forward exactly once;
an unrelated edit stops recovery instead of overwriting that edit.
"""
from __future__ import annotations
import base64
import contextlib
import hashlib
import json
import os
from pathlib import Path
import tempfile
import threading
import time


class Conflict(ValueError):
    pass


def digest(data):
    return hashlib.sha256(data).hexdigest() if data is not None else None


def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def safe_path(root, relative):
    root = Path(root).resolve()
    rel = Path(relative)
    if rel.is_absolute() or '..' in rel.parts or ':' in str(relative):
        raise ValueError('拒绝项目外路径')
    path = (root / rel).resolve()
    if not path.is_relative_to(root) or path == root:
        raise ValueError('拒绝项目外路径或链接')
    return path


def read_bytes(path):
    return path.read_bytes() if path.exists() else None


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.web-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


_mutex = threading.RLock()


class Store:
    def __init__(self, root):
        self.root = Path(root).resolve()
        self.journal = safe_path(self.root, 'runtime/web/transaction.json')

    @contextlib.contextmanager
    def locked(self):
        with _mutex:
            lock = safe_path(self.root, 'runtime/.web.lock')
            lock.parent.mkdir(parents=True, exist_ok=True)
            with open(lock, 'a+b') as stream:
                if stream.tell() == 0:
                    stream.write(b'0')
                    stream.flush()
                deadline = time.monotonic() + 10
                while True:
                    try:
                        stream.seek(0)
                        if os.name == 'nt':
                            import msvcrt
                            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
                        else:
                            import fcntl
                            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        break
                    except OSError:
                        if time.monotonic() > deadline:
                            raise Conflict('项目正在写入，请稍后重试')
                        time.sleep(.05)
                try:
                    self.recover()
                    yield
                finally:
                    stream.seek(0)
                    if os.name == 'nt':
                        msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
                    else:
                        fcntl.flock(stream, fcntl.LOCK_UN)

    def recover(self):
        if not self.journal.exists():
            return
        try:
            plan = json.loads(self.journal.read_text(encoding='utf-8'))
            if plan['schema'] != 1:
                raise ValueError('version')
            # Validate the entire plan before making further writes.
            for entry in plan['writes']:
                current = digest(read_bytes(safe_path(self.root, entry['path'])))
                if current not in (entry['before'], entry['after']):
                    raise Conflict('未完成事务与外部编辑冲突；保留现场，请 DM 检查 transaction.json')
            for entry in plan['writes']:
                path = safe_path(self.root, entry['path'])
                current = digest(read_bytes(path))
                if current == entry['after']:
                    continue
                if current != entry['before']:
                    raise Conflict('写入期间文件改变，事务暂停')
                data = base64.b64decode(entry['data'])
                if digest(data) != entry['after']:
                    raise ValueError('hash')
                atomic_write(path, data)
            self.journal.unlink()
        except Conflict:
            raise
        except (ValueError, KeyError, TypeError) as exc:
            raise Conflict('事务日志损坏；未重置任何存档，请 DM 修复') from exc

    def commit(self, changes, expected):
        """Caller holds locked(). Changes are relative path -> bytes, insertion ordered."""
        if self.journal.exists():
            raise Conflict('尚有未恢复的事务')
        for rel, sha in expected.items():
            if digest(read_bytes(safe_path(self.root, rel))) != sha:
                raise Conflict(f'文件已由其他写入者修改：{rel}；请重读后裁决')
        entries = []
        for rel, data in changes.items():
            path = safe_path(self.root, rel)
            before = digest(read_bytes(path))
            if rel not in expected or before != expected[rel]:
                raise Conflict('事务缺少文件版本')
            entries.append(dict(path=rel, before=before, after=digest(data),
                                data=base64.b64encode(data).decode('ascii')))
        atomic_write(self.journal, encode(dict(schema=1, writes=entries)))
        self.recover()


class Batch:
    """In-memory changes, with a read set for optimistic concurrency checks."""
    def __init__(self, store):
        self.store = store
        self.expected = {}
        self.changes = {}

    def read(self, rel):
        if rel in self.changes:
            return self.changes[rel]
        data = read_bytes(safe_path(self.store.root, rel))
        self.expected.setdefault(rel, digest(data))
        return data

    def text(self, rel):
        return (self.read(rel) or b'').decode('utf-8-sig')

    def write(self, rel, data):
        self.read(rel)
        self.changes[rel] = data.encode('utf-8') if isinstance(data, str) else data

    def append(self, rel, text):
        self.write(rel, (self.read(rel) or b'') + text.encode('utf-8'))

    def commit(self):
        self.store.commit(self.changes, self.expected)
