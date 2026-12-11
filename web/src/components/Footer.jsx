import Logo from './Logo.jsx'
import './Footer.css'

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <Logo className="footer__logo" />
        <p className="footer__credit">Created by Taha Akhtar</p>
      </div>
    </footer>
  )
}
