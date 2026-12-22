// The common client builder loads local CSS as text in both host packages.
declare module '*.css' {
  const text:string
  export default text
}
