/** The PaiPai mark: a lowercase p whose bowl is an old holed paisa coin and a budget ring, with one slice pulled out.
 *  `color` paints the p and `accent` the slice. src/app/icon.svg is the same mark on the app-icon square.
 *  The box is set by eye, not by the outline: the stem and descender pull the weight left and the bowl pulls it up,
 *  so an outline-centred mark looks high and left. Android’s ic_wallet.xml and icon.svg carry the same correction. */
export function LogoMark({size=24,color='currentColor',accent='#FFB547'}:{size?:number;color?:string;accent?:string}){
  return <svg width={size} height={size} viewBox="22 22 58 58" aria-hidden="true" focusable="false">
    <path d="M36,30.5Q36,29 37.5,29H45V74.5A4.5,4.5 0 0 1 36,74.5Z" fill={color}/>
    <path d="M67.449,48.177A13.5,13.5 0 1 1 52.823,33.551" fill="none" stroke={color} strokeWidth={9}/>
    <path d="M57.177,31.551A13.5,13.5 0 0 1 69.449,43.823" fill="none" stroke={accent} strokeWidth={9}/>
  </svg>;
}
