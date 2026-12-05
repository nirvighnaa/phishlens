from typing import Literal

from pydantic import BaseModel, Field

from app.utils.validators import MAX_URL_LENGTH


class AnalysisRequest(BaseModel):
    url: str = Field(min_length=1, max_length=MAX_URL_LENGTH)


class Indicator(BaseModel):
    id: str
    points: int
    title: str
    explanation: str


class TechnicalAnalysis(BaseModel):
    scheme: str
    hostname: str
    port: int | None
    url_length: int
    path_length: int
    query_parameter_count: int
    suffix: str
    has_fragment: bool


class AnalysisResponse(BaseModel):
    risk_score: int = Field(ge=0, le=100)
    ml_phishing_probability: float | None = Field(ge=0, le=1)
    rule_score: int = Field(ge=0, le=100)
    classification: Literal["low", "moderate", "high"]
    indicators: list[Indicator]
    technical: TechnicalAnalysis
    recommendations: list[str]


class ErrorResponse(BaseModel):
    detail: str


class Evaluation(BaseModel):
    accuracy: float
    precision: float
    recall: float
    f1: float
    roc_auc: float
    confusion_matrix: list[list[int]]


class ModelCandidate(BaseModel):
    model: str
    variant: str
    features: list[str]
    validation: Evaluation


class ModelInfo(BaseModel):
    available: bool
    selected: ModelCandidate | None = None
    candidates: list[ModelCandidate] = Field(default_factory=list)
    test: Evaluation | None = None
    split: str | None = None
    selection: str | None = None
