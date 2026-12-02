import { STORE_NAME } from "../api/_lib/catalog.js";
import { useCart, usePath } from "./lib.js";
import Shop from "./pages/Shop.jsx";
import OrderResult from "./pages/OrderResult.jsx";
import Admin from "./pages/Admin.jsx";

export default function App() {
  const [path, navigate] = usePath();
  const cartApi = useCart();
  const count = cartApi.cart.reduce((s, l) => s + l.quantity, 0);
  const link = (to) => (e) => { e.preventDefault(); navigate(to); };

  let page;
  if (path === "/order/success") page = <OrderResult kind="success" cartApi={cartApi} navigate={navigate} />;
  else if (path === "/order/cancel") page = <OrderResult kind="cancel" navigate={navigate} />;
  else if (path === "/admin") page = <Admin />;
  else page = <Shop cartApi={cartApi} />;

  return (
    <>
      <div className="demo-banner">
        Demo store for the <b>Purpose Gateway</b> university project · test mode, no real money moves
      </div>
      <header className="header">
        <a href="/" className="brand" onClick={link("/")}>
          <span className="brand__mark" aria-hidden="true">ন</span>
          <span>{STORE_NAME}<small>Handmade in Bangladesh</small></span>
        </a>
        <a
          href="/#cart" className="cart-link"
          onClick={(e) => { if (path !== "/") { e.preventDefault(); navigate("/"); } }}
        >
          Cart <span className="cart-link__count">{count}</span>
        </a>
      </header>
      <main className="main">{page}</main>
      <footer className="footer">
        <span>{STORE_NAME} is a fictional shop. Payments are processed by Purpose Gateway in test mode.</span>
        <a href="/admin" onClick={link("/admin")}>Store admin</a>
      </footer>
    </>
  );
}
