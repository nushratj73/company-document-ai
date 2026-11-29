import "./Pagination.css";

function Pagination({
  totalItems,
  currentPage,
  itemsPerPage,
  onPageChange,
  onItemsPerPageChange,
  position = "bottom",
}) {
  const totalPages = Math.max(
    1,
    Math.ceil(totalItems / itemsPerPage)
  );

  const startIndex =
    totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;

  const endIndex = Math.min(
    currentPage * itemsPerPage,
    totalItems
  );

 
  return (
    <div
      className={
        position === "top"
          ? "pagination-top"
          : "pagination-container"
      }
    >
      {position === "top" ? (
        <div className="pagination-page-size">
          <label>Show entries</label>

          <select
            value={itemsPerPage}
            onChange={(e) =>
              onItemsPerPageChange(Number(e.target.value))
            }
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={30}>30</option>
            <option value={40}>40</option>
            <option value={50}>50</option>
          </select>
        </div>
      ) : (
        <>
          <div className="pagination-info">
            Showing {startIndex}–{endIndex} of {totalItems}
          </div>

          <div className="pagination-actions">
            <div className="pagination-controls">
              <button
                disabled={currentPage === 1}
                onClick={() => onPageChange(currentPage - 1)}
              >
                Previous
              </button>

              {Array.from({ length: totalPages }, (_, index) => (
                <button
                  key={index + 1}
                  className={currentPage === index + 1 ? "active" : ""}
                  onClick={() => onPageChange(index + 1)}
                >
                  {index + 1}
                </button>
              ))}

              <button
                disabled={currentPage === totalPages}
                onClick={() => onPageChange(currentPage + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );

}

export default Pagination;
