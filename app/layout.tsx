import Link from './AdaptiveLink'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import Header from './header'
import DataSaverBanner from './DataSaver'
import './global.css'
import './controls.css'

export const metadata = {title:'ORDinary • Singapore university planner',description:'Plan Singapore university applications around National Service, from enlistment to enrolment.'}

export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en-SG" className={GeistSans.className+' '+GeistMono.variable} data-theme="dark" suppressHydrationWarning>
    <body>
      <script dangerouslySetInnerHTML={{__html:"try{if(localStorage.getItem('ord-theme')==='light') document.documentElement.dataset.theme='light'}catch{}"}}/>
      <a href="#content" className="skipLink">Skip to content</a>
      <Header/>
      <div id="content" tabIndex={-1}>{children}</div>
      <DataSaverBanner/>
      <footer className="foot"><span>ORDinary · Independent student planner</span><Link href="/compare">Compare universities</Link><Link href="/sources">Sources & updates</Link><Link href="/#privacy">Privacy</Link></footer>
    </body>
  </html>
}
