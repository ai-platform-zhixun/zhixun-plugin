declare module 'zx:slide-parser' {
  export function docxToText(bytes:Uint8Array,opts?:{maxChars?:number}):Promise<string>
  export function pptxToText(bytes:Uint8Array):Promise<string>
  export function assertZipInflatesWithinLimits(bytes:Uint8Array,limits:{
    maxParts:number;maxPartBytes:number;maxTotalBytes:number
  }):Promise<void>
}
