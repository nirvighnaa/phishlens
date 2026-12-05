from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import analysis, health
from app.core.config import settings
from app.services.prediction import PredictionService


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.predictor = PredictionService()
    app.state.analysis_limiter = analysis.AnalysisLimiter(settings.ANALYSES_PER_MINUTE)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="Offline lexical analysis of HTTP and HTTPS URLs.",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin for origin in settings.CORS_ORIGINS if origin != "*"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, _exc: RequestValidationError):
    return JSONResponse(
        status_code=422, content={"detail": "Submit a URL string of 1 to 2048 characters."}
    )


app.include_router(health.router, prefix="/api", tags=["Health"])
app.include_router(analysis.router, prefix="/api", tags=["Analysis"])
