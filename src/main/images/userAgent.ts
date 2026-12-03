import { join } from 'node:path'

/** The user agent: the app's name and version and where it comes from, nothing dressed as a browser (D7). */
export const userAgent = (version: string): string =>
  `Metis/${version} (+https://github.com/Puffinnois/metis)`

/** The folder in the data folder that holds the pictures; deletable, refilled as pictures are shown. */
export const imagesDir = (dataDir: string): string => join(dataDir, 'images')
