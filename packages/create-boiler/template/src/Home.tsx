import { Counter } from './Counter'

// A server component: `async`, reads what it needs, ships no JavaScript.
export async function Home() {
  const time = new Date().toLocaleTimeString('en-GB')
  return (
    <>
      <h1>Hello</h1>
      <p>Rendered on the server at {time}.</p>
      <Counter />
      <ul>
        <li>
          <a href="/api/hello/you">/api/hello/you</a>, a validated JSON route
        </li>
        <li>
          <a href="/api/docs">/api/docs</a>, its OpenAPI documentation
        </li>
        <li>
          <a href="https://boiler.spunto.net/docs">The docs</a>
        </li>
      </ul>
    </>
  )
}
