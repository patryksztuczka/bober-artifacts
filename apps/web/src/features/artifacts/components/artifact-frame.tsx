const SANDBOX =
  "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads";

export const ArtifactFrame = ({
  contentUrl,
  title,
}: {
  readonly contentUrl: string;
  readonly title: string;
}) => (
  <iframe
    key={contentUrl}
    src={contentUrl}
    title={title}
    sandbox={SANDBOX}
    referrerPolicy="no-referrer"
    className="min-h-0 w-full flex-1 border-0 bg-white scheme-light"
  />
);
