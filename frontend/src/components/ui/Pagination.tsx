import { useTranslation } from "react-i18next";

interface PaginationProps {
  offset: number;
  limit: number;
  total: number;
  onChange: (offset: number) => void;
}
export function Pagination({
  offset,
  limit,
  total,
  onChange,
}: PaginationProps) {
  const { t } = useTranslation();
  const currentPage = Math.floor(offset / limit) + 1;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : offset + 1;
  const end = Math.min(offset + limit, total);

  return (
    <div className="pagination">
      <span>
        {t("common.showing", { start, end, total })}
      </span>
      <div>
        <button
          className="secondary-button"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          {t("common.previous")}
        </button>
        <span>
          {t("common.pageOf", {
            current: currentPage,
            count: pageCount,
          })}
        </span>
        <button
          className="secondary-button"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          {t("common.next")}
        </button>
      </div>
    </div>
  );
}
