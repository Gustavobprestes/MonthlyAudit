from fastapi import APIRouter, Depends, Path, Query

from app.core.security import require_admin
from app.services.justica_aberta_service import (
    get_serventia_details_by_cns,
    search_serventias_cnj,
)

justica_aberta_router = APIRouter(
    prefix="/justica-aberta",
    tags=["Justiça Aberta CNJ"],
)


@justica_aberta_router.get("/search")
async def search_justica_aberta(
    q: str = Query(..., min_length=2, max_length=120, description="CNS, nome ou município"),
    uf: str = Query("", max_length=2, pattern=r"^[A-Za-z]{0,2}$", description="Sigla da UF (opcional)"),
    per_page: int = Query(12, ge=1, le=25),
    admin: dict = Depends(require_admin),
):
    return await search_serventias_cnj(query=q, uf=uf.upper(), per_page=per_page)


@justica_aberta_router.get("/cns/{cns}")
async def get_justica_aberta_by_cns(
    cns: str = Path(..., min_length=1, max_length=20, pattern=r"^[0-9.\-]+$"),
    admin: dict = Depends(require_admin),
):
    return await get_serventia_details_by_cns(cns)