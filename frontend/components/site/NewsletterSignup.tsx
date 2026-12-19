import { Button } from "@components/ui/button";
import { Input } from "@components/ui/input";
import NewsletterForm from "./NewsletterForm";

export default function NewsletterSignup({ placement }: { placement: "footer" | "about" }) {
  return (
    <NewsletterForm placement={placement}>
      <label htmlFor={`newsletter-email-${placement}`} className="text-sm font-medium text-muted-foreground">
        Newsletter
      </label>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        New data, methods posts, and package releases. No spam.
      </p>
      <div className="mt-3 flex gap-2">
        <Input
          id={`newsletter-email-${placement}`}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          className="min-w-0 flex-1"
        />
        <Button type="submit">
          <span className="group-aria-busy:hidden">Subscribe</span>
          <span className="hidden group-aria-busy:inline">Sending…</span>
        </Button>
      </div>
    </NewsletterForm>
  );
}
