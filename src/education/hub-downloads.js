/* The "Your downloads" bar in the /education hub footer. */
import { downloadsBar } from './ai/downloads.js'

document.getElementById('e-downloads')?.replaceWith(downloadsBar())
