import './guide.css'
import { wireBackLinks } from './back.js'
import { initResourceWebMCP } from '../webmcp-resources.js'
import { initCopyButtons, initFoldingPrompts, initHelperLabels, initOSPick } from './guide-common.js'

initOSPick()
initHelperLabels()
initCopyButtons()
initFoldingPrompts()
wireBackLinks()
initResourceWebMCP()
