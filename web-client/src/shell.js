const iconPaths={
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.3 8.7-2.2 4.4-4.4 2.2 2.2-4.4 4.4-2.2Z"/>',
  book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20"/><path d="M8 7h8m-8 3h6"/>',
  sound:'<path d="m11 5-6 4H2v6h3l6 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/>',
  mute:'<path d="m11 5-6 4H2v6h3l6 4V5Z"/><path d="m17 9 5 6m0-6-5 6"/>',
  move:'<path d="m5 8 7-5 7 5v8l-7 5-7-5V8Z"/><path d="m5 8 7 5 7-5M12 13v8m0-18v5"/>',
  blade:'<path d="m4 20 5-5m4-11 7 7-9 9-7-7 2-2"/><path d="m14 6 4-4 4 4-4 4m-6-2 4 4m-8 4 2 2"/>',
  guard:'<path d="M12 22s8-4 8-12V5l-8-3-8 3v5c0 8 8 12 8 12Z"/><path d="m9 12 2 2 4-4"/>',
  next:'<path d="M7 17 17 7M7 7h10v10"/><path d="M4 4v4m0-4h4"/>',
  die:'<path d="M5 3h14l2 2v14l-2 2H5l-2-2V5l2-2Z"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  reset:'<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/>',
  log:'<path d="M8 6h13m-13 6h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01m0 6h.01"/>',
  close:'<path d="m18 6-12 12M6 6l12 12"/>',
  spark:'<path d="m12 3-1.3 5.7L5 11l5.7 1.3L12 18l1.3-5.7L19 11l-5.7-2.3L12 3Z"/><path d="m19 14-.8 2.2L16 17l2.2.8L19 20l.8-2.2L22 17l-2.2-.8L19 14Zm-14-4-.8 2.2L2 13l2.2.8L5 16l.8-2.2L8 13l-2.2-.8L5 10Z"/>',
  pedestal:'<path d="m3 9 9-5 9 5-9 5-9-5Z"/><path d="m3 15 9 5 9-5M3 9v6m18-6v6M12 14v6"/>',
  crown:'<path d="m2 8 5 5 5-9 5 9 5-5-2 11H4L2 8Z"/><path d="M4 22h16"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
};
const icon=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]}</svg>`;
export function mountShell(){ document.querySelector('#app').innerHTML=`
  <div class="load-screen" id="loadScreen"><div class="load-inner"><span class="brand-symbol">${icon('pedestal',50)}</span><h2>白 境</h2><p>A STUDY OF STONE</p><div class="loading-line"></div></div></div>
  <main class="app">
    <header class="topbar"><a class="brand" href="#" aria-label="白境 ALABASTER"><span class="brand-symbol">${icon('pedestal',38)}</span><span><span class="brand-name">白境</span><span class="brand-en">A L A B A S T E R</span></span></a><div class="header-center"><i></i>THE WHITE SANCTUARY　/　STAGE 01</div><nav class="toolbar" aria-label="游戏设置"><button class="icon-button" id="logButton" title="战斗记录" aria-label="战斗记录">${icon('log')}</button><button class="icon-button" id="soundButton" title="开启音效" aria-label="开启音效">${icon('mute')}</button><button class="tutorial-button" id="tutorialButton" title="查看战斗手册">${icon('book')} <span>战斗手册</span></button></nav></header>
    <div class="workspace">
      <aside class="sidebar" aria-label="角色与敌人"><div class="section-label">阵营 · 行动者 <span>ROSTER 01/04</span></div>
        <article class="character-card"><div class="card-top"><span>NO. 001　/　VANGUARD</span><span class="edition">唯一执棋者</span></div><div class="portrait-wrap" id="portrait" aria-label="白色雕塑风格的执白者棋子"><span class="portrait-caption">白色之誓</span></div>
          <div class="card-info"><div class="character-heading"><h2>执白者</h2><span class="class-badge">棱镜先锋</span></div><div class="character-sub">THE PALE VANGUARD · Lv.01</div>
            <div class="health-label"><span>生命　/　VITALITY</span><strong id="healthText">10<small> / 10</small><span class="shield" id="shieldText"></span></strong></div><div class="health-bar" id="healthBar" role="meter" aria-label="执白者生命值" aria-valuemin="0" aria-valuemax="10" aria-valuenow="10">${Array.from({length:10},(_,i)=>`<i class="health-slot${i===9?' last':''}"></i>`).join('')}</div>
            <div class="stats-row"><div class="stat"><span>主行动</span><strong><b>1</b> 次攻击</strong></div><div class="stat"><span>副行动</span><strong><b>3</b> 格移动</strong></div><div class="stat"><span>守势</span><strong><b>2</b> 点格挡</strong></div></div>
          </div><div class="card-trait">${icon('spark')}<div><div class="trait-title">棱光回响</div><p>投出 6 点时，沐浴白光，回复 1 点生命。</p></div></div>
        </article>
        <section class="opponents"><div class="section-label">对弈者 <span id="enemyCount">03 位</span></div><div class="enemy-list" id="enemyList"></div><div class="enemy-details" id="enemyDetails">轻触敌方肖像，可查看其战斗习性。</div></section>
        <div class="side-note">石不语，而影迹尚存。<br>愿你的每一着都无愧于白。</div>
      </aside>
      <section class="battlefield" aria-label="白色圣所六边形战场">
        <div class="battle-heading"><div><div class="scene-chapter">THE WHITE SANCTUARY <span>/ &nbsp;NO. 001</span></div><h1>白色圣所</h1><div class="battle-subtitle">第一乐章 <em>·</em> 石中回响 <em>·</em> 初次交锋</div></div>
          <div class="turn-indicator" id="turnIndicator"><span class="turn-number" id="roundNumber">01</span><span><small>回合 · ROUND</small><span class="phase-label" id="phaseLabel">你的回合</span></span></div></div>
        <div class="scene-wrap" id="scene"><div class="scene-labels" id="sceneLabels"></div><div class="hover-tooltip" id="hoverTooltip" hidden></div>
          <div class="scene-corner">${icon('pedestal',33)} <span>37 HEXES<br>HAND-CARVED IN LIGHT</span></div><div class="scene-legend"><span><i></i>可移动</span><span><i class="legend-enemy"></i>敌对雕像</span></div></div>
        <div class="battle-bottom"><div class="battle-status"><div class="status-message" id="statusMessage">${icon('spark')} <span>择一枚浅色棋格，踏出第一步。</span></div><button class="log-toggle" id="logToggle">${icon('log')} 战况 <span id="logCount">00</span></button></div>
          <div class="action-dock"><button class="action-button" id="moveButton" aria-pressed="true"><span class="action-icon">${icon('move')}</span><span><span class="action-name">踏步</span><span class="action-desc">移动至多 3 格</span></span><kbd>M</kbd></button><button class="action-button attack" id="attackButton" aria-pressed="false"><span class="action-icon">${icon('blade')}</span><span><span class="action-name">斩击</span><span class="action-desc">掷骰决定伤害</span></span><kbd>A</kbd></button><button class="action-button" id="guardButton"><span class="action-icon">${icon('guard')}</span><span><span class="action-name">守势</span><span class="action-desc">格挡 2 点伤害</span></span><kbd>G</kbd></button><button class="end-turn" id="endTurnButton"><span><strong id="endTurnTitle">结束回合</strong><small id="endTurnSub">END TURN</small></span>${icon('next')}</button></div>
          <div class="dock-hint"><span><kbd>拖曳右键</kbd> 旋转石台</span><span><kbd>滚轮</kbd> 缩放</span><span><kbd>M</kbd> 移动</span><span><kbd>A</kbd> 斩击</span><span><kbd>Enter</kbd> 结束回合</span></div></div>
      </section>
    </div><footer class="footer"><span class="footer-mark">ALABASTER STUDIO</span><span class="footer-center">A SMALL TACTICS GAME ABOUT LIGHT & STONE</span><span><i></i> 第一章　·　初见</span></footer>
  </main>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <aside class="battle-log" id="battleLog" aria-label="战况记录" hidden></aside>`;


}
