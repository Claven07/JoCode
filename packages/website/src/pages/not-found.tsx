import { href } from "../site"

export function NotFound() {
  return (
    <div class="wrap page">
      <h1 class="display page-title">Page not found</h1>
      <p class="lead">There is no page at this address.</p>
      <p class="mt-8">
        <a href={href("/")} class="button button-primary">
          Go to the home page
        </a>
      </p>
    </div>
  )
}
