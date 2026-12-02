declare module 'virtual:spunto-boiler/app' {
  const app: {
    fetch(request: Request, env?: unknown, executionCtx?: any): Response | Promise<Response>
  }
  export default app
}
