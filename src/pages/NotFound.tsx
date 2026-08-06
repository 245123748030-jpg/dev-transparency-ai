import { motion } from "framer-motion";
import { Link } from "react-router";
import { Brand } from "@/components/Brand";

export default function NotFound() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="flex min-h-screen flex-col bg-background"
    >
      <header className="border-b-2 border-foreground/10">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-8">
          <Brand />
        </div>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-md border-2 border-foreground bg-card px-8 py-12 text-center shadow-hard-lg">
          <p className="font-mono text-5xl font-bold text-primary">404</p>
          <h1 className="mt-4 text-xl font-bold tracking-tight">
            Page not found
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            This route doesn't exist — or the repository it described hasn't
            been committed yet.
          </p>
          <Link
            to="/"
            className="mt-7 inline-flex items-center gap-2 border-2 border-foreground bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-hard-sm transition-transform hover:-translate-y-0.5 active:translate-y-0"
          >
            Back to the landing page
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
