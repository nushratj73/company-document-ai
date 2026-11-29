
function Header({ user, onMenuClick,   pageTitle, pageSubtitle, }) {
  const userName = user?.full_name || user?.name || user?.email || "User";

  const userInitial = userName.charAt(0).toUpperCase();
  const roleName =
  typeof user?.role === "string"
    ? user.role
    : user?.role?.name || "Workspace User";

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="header-menu-button"
          onClick={onMenuClick}
          aria-label="Toggle sidebar"
        >
          ☰
        </button>

        <div className="header-page-info">
          <h2>{pageTitle}</h2>
          <p>{pageSubtitle}</p>
        </div>
      </div>

      <div className="header-right">
        <div className="header-user-info">
          <div className="header-user-avatar">
            {userInitial}
          </div>

          <div className="header-user-details">
            <span>{userName}</span>
           <small>{roleName}</small>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
