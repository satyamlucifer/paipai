import { createElement, type AnchorHTMLAttributes } from 'react';
export default function LocalLink(props:AnchorHTMLAttributes<HTMLAnchorElement>){return createElement('a',{...props,href:'./index.html'});}
