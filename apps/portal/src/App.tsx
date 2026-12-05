import { RouterProvider } from "react-router"
import { AuthProvider } from "./context/AuthContext"
import { createPortalRouter } from "./router"

const router = createPortalRouter()

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  )
}
