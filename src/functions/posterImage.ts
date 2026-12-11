// Turns a poster (see tournamentPoster.ts) into a png and downloads it. These
// need a browser, so they are kept apart from the functions that build the
// posters.

import { POSTER_HEIGHT, POSTER_WIDTH } from '@/functions/tournamentPoster'
import { toPng as htmlToPng } from 'html-to-image'

export const downloadImage = (dataUrl: string, name: string) => {
  const link = document.createElement('a')
  link.hidden = true
  link.download = `${name}.png`
  link.href = dataUrl
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

// Draws a poster off screen and makes a png of exactly POSTER_WIDTH x
// POSTER_HEIGHT pixels.
export const renderPoster = async (html: string) => {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none'
  host.innerHTML = html
  document.body.appendChild(host)
  try {
    const poster = host.firstElementChild as HTMLElement
    return await htmlToPng(poster, {
      width: POSTER_WIDTH,
      height: POSTER_HEIGHT,
      pixelRatio: 1,
      backgroundColor: '#242424', // var(--c-background)
    })
  } finally {
    document.body.removeChild(host)
  }
}
