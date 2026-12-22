from app.api.v1.claims import router as claims_router
from app.api.v1.policies import router as policies_router
from app.api.v1.policyholders import router as policyholders_router
from app.api.v1.reimbursements import router as reimbursements_router

__all__ = [
    "claims_router",
    "policies_router",
    "policyholders_router",
    "reimbursements_router",
]
