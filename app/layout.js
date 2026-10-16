import './globals.css'

export const metadata = {
  title: 'Git Report Automation',
  description: 'Auto-generate daily work reports',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 font-sans min-h-screen flex flex-col">
        {children}
      </body>
    </html>
  )
}

