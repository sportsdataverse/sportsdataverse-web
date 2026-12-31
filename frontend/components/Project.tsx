import { useState } from "react";
import { BsGithub } from "react-icons/bs";
import { MdOutlineLink } from "react-icons/md";
import { textLink } from "@components/site/PublicDataPage";
import type { ProjectType } from "@lib/types";

const action = textLink + " inline-flex min-h-11 items-center gap-2";
const linkOptions = { target: "_blank", rel: "noopener noreferrer", className: action };

export default function Project({ project }: { project: ProjectType }) {
  const [failed, setFailed] = useState(false);
  const { name, tools, coverImage, description, githubURL, previewURL } = project;
  return (
    <article className="flex min-w-0 flex-col gap-5 rounded-lg border bg-card p-5 text-card-foreground shadow-sm sm:flex-row">
      {coverImage && !failed && (
        <div className="relative aspect-[1200/630] shrink-0 overflow-hidden rounded-md sm:w-1/3 sm:self-start">
          <img src={coverImage} alt="" width={1200} height={630} loading="lazy" referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(true)} />
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-2 [overflow-wrap:anywhere]">
        <h2 className="text-lg font-bold">{name}</h2>
        {description.length > 350 ? (
          <details>
            <summary className="cursor-pointer py-3 text-sm font-medium">Read description for {name}</summary>
            <p className="text-sm">{description}</p>
          </details>
        ) : description && <p className="text-sm">{description}</p>}
        {!!tools?.length && (
          <ul aria-label="Tools" className="flex flex-wrap gap-1">
            {tools.map(tool => <li key={tool} className="min-w-0 rounded bg-secondary px-2 py-1 text-xs text-secondary-foreground">{tool}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap gap-x-6 text-sm">
          {githubURL && <a {...linkOptions} href={githubURL}>
            <BsGithub aria-hidden="true" className="size-5" />Source<span className="sr-only"> for {name} (new tab)</span>
          </a>}
          {previewURL && <a {...linkOptions} href={previewURL}>
            <MdOutlineLink aria-hidden="true" className="size-5" />Preview<span className="sr-only"> for {name} (new tab)</span>
          </a>}
          {!githubURL && !previewURL && <p className="text-muted-foreground">No public links available.</p>}
        </div>
      </div>
    </article>
  );
}
