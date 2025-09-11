from typing import Dict
import logging

logger = logging.getLogger("error_handler")

class ErrorHandlerSubgraph:
    @staticmethod
    def handle_error(state: Dict) -> Dict:
        error_info = state.get('error', '未知错误')
        logger.error(f"流程中断，错误信息: {error_info}")
        state['error'] = True
        return state
