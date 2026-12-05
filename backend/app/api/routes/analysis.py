from threading import Lock
from time import monotonic

from fastapi import APIRouter, HTTPException, Request

from app.schemas.analysis import AnalysisRequest, AnalysisResponse, ErrorResponse, ModelInfo
from app.services.analysis import analyze
from app.utils.validators import URLValidationError

router = APIRouter()


class AnalysisLimiter:
    """Bounded process-local fixed windows, keyed by peer IP."""

    def __init__(self, limit: int):
        self.limit = limit
        self.lock = Lock()
        self.clients: dict[str, int] = {}
        self.started = monotonic()

    def allow(self, client: str) -> bool:
        with self.lock:
            now = monotonic()
            if now - self.started >= 60:
                self.started = now
                self.clients.clear()
            used = self.clients.get(client, 0)
            if used >= self.limit or (not used and len(self.clients) >= 10_000):
                return False
            self.clients[client] = used + 1
            return True


@router.post(
    "/analyze", response_model=AnalysisResponse,
    responses={400: {"model": ErrorResponse}, 422: {"model": ErrorResponse},
               429: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
)
def analyze_url(body: AnalysisRequest, request: Request):
    peer = request.client.host if request.client else "unknown"
    if not request.app.state.analysis_limiter.allow(peer):
        raise HTTPException(429, "Too many analyses. Try again shortly.", headers={"Retry-After": "60"})
    try:
        return analyze(body.url, request.app.state.predictor)
    except URLValidationError as exc:
        raise HTTPException(400, str(exc)) from None
    except Exception:
        raise HTTPException(500, "Analysis could not be completed.") from None


@router.get("/model", response_model=ModelInfo)
def model_info(request: Request):
    metadata = request.app.state.predictor.metadata
    if metadata is None:
        return ModelInfo(available=False)
    return ModelInfo(available=True, **{
        key: metadata[key] for key in ("selected", "candidates", "test", "split", "selection")
    })
