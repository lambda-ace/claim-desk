from typing import Generic, TypeVar

from pydantic import BaseModel

SchemaType = TypeVar("SchemaType")


class PaginatedResponse(BaseModel, Generic[SchemaType]):
    items: list[SchemaType]
    total: int
    offset: int
    limit: int
