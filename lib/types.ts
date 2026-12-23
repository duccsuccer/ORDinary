export type Uni = {
 id: string // uppercase abbreviation
 name: string
 resultsRelease?: boolean
 open?: string
 close?: string
 windowSource?: number
 report?: string
 reportSource?: number
 sources: {title:string;url:string;checked:string;evidence:string}[]
 facts: {label:string;text:string;source:number}[]
 docs: {task:string;source:number}[]
}
