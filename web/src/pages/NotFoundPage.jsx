import { Link } from 'react-router'
import Footer from '../components/Footer.jsx'
import Panel from '../components/ui/Panel.jsx'
import './NotFoundPage.css'

export default function NotFoundPage() {
  return (
    <div className="page-frame">
      <main className="not-found">
        <Panel className="not-found__panel">
          <h1>Page not found</h1>
          <p className="not-found__text">The page you were looking for does not exist.</p>
          <Link to="/">Go to dashboard</Link>
        </Panel>
      </main>
      <Footer />
    </div>
  )
}
