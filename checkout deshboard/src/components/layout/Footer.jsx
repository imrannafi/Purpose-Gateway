export default function Footer() {
  return (
    <footer className="footer">
      <p>&copy; <span id="year">{new Date().getFullYear()}</span> Purpose Gateway. All rights reserved.</p>
      <nav aria-label="Legal">
        <a href="#">Privacy Policy</a><span>|</span><a href="#">Terms of Service</a><span>|</span><a href="#">Contact Us</a>
      </nav>
    </footer>
  );
}
