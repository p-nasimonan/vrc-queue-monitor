import { Link } from "react-router-dom";
import { css } from "../../styled-system/css";

export function NotFoundPage() {
  return (
    <div className={css({ minH: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4 })}>
      <p className={css({ fontSize: "xl", color: "text" })}>ページが見つかりません</p>
      <Link to="/" className={css({ color: "accent", fontWeight: "600" })}>
        トップへ戻る
      </Link>
    </div>
  );
}
