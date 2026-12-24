import {chromium, firefox, webkit} from '@playwright/test'

export function launchBrowser(){
  const name=(process.env.BROWSER||'chromium').toLowerCase()
  if(name==='firefox') return firefox.launch()
  if(name==='webkit') return webkit.launch()
  return chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
}
