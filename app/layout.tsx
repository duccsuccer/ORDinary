import Link from 'next/link'
import { GeistSans } from 'geist/font/sans'
import Header from './header'
import './global.css'
export const metadata = {title:'ORDinary • Singapore university planner',description:'Plan Singapore university applications around National Service, from enlistment to enrolment.'}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en-SG" className={GeistSans.className} suppressHydrationWarning><body>
 <Header/>{children}
 <footer className="foot"><span>ORDinary · Independent student planner</span><Link href="/compare">Compare universities</Link><Link href="/sources">Sources & updates</Link><Link href="/#privacy">Privacy</Link></footer>
 </body></html>
}
