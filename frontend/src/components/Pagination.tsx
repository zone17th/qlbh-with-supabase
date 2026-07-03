import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

interface Props {
  page: number;
  pageSize?: number;
  pageSizeOptions?: number[];
  totalElements?: number;
  totalPages: number;
  onChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}

export function Pagination({
  page,
  pageSize,
  pageSizeOptions = [10, 20, 50, 100],
  totalElements,
  totalPages,
  onChange,
  onPageSizeChange,
}: Props) {
  const maxPage = Math.max(totalPages, 1);
  const canGoBack = page > 0;
  const canGoForward = page + 1 < totalPages;
  const rangeStart = totalElements && pageSize ? page * pageSize + 1 : 0;
  const rangeEnd = totalElements && pageSize ? Math.min((page + 1) * pageSize, totalElements) : 0;
  const [pageText, setPageText] = useState(String(page + 1));

  useEffect(() => {
    setPageText(String(page + 1));
  }, [page]);

  function goToPage() {
    const nextPage = Number(pageText);
    if (!Number.isFinite(nextPage)) {
      setPageText(String(page + 1));
      return;
    }
    const clampedPage = Math.min(Math.max(Math.trunc(nextPage), 1), maxPage);
    setPageText(String(clampedPage));
    if (clampedPage - 1 !== page) onChange(clampedPage - 1);
  }

  return (
    <div className="pagination">
      <div className="pagination__range">
        {totalElements != null && pageSize != null && (
          <span>Hiển thị {totalElements > 0 ? `${rangeStart}-${rangeEnd}` : "0"} / {totalElements}</span>
        )}
      </div>
      <div className="pagination__middle">
        {pageSize != null && onPageSizeChange && (
          <label className="pagination__control pagination__control--select">
            <select
              aria-label="Số dòng mỗi trang"
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              value={pageSize}
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option} / trang
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="pagination__control">
          <span>Đến trang</span>
          <input
            aria-label="Số trang"
            max={maxPage}
            min={1}
            onBlur={goToPage}
            onChange={(event) => setPageText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") goToPage();
            }}
            type="number"
            value={pageText}
          />
        </label>
        <span className="pagination__page-label">Trang {page + 1} / {maxPage}</span>
      </div>
      <div className="pagination__actions">
        <button disabled={!canGoBack} onClick={() => onChange(0)}>Trang đầu</button>
        <button aria-label="Trang trước" disabled={!canGoBack} onClick={() => onChange(page - 1)} title="Trang trước">
          <ChevronLeft size={18} />
        </button>
        <button aria-label="Trang sau" disabled={!canGoForward} onClick={() => onChange(page + 1)} title="Trang sau">
          <ChevronRight size={18} />
        </button>
        <button disabled={!canGoForward} onClick={() => onChange(maxPage - 1)}>Trang cuối</button>
      </div>
    </div>
  );
}
