export const FailureText = ({ message }: { readonly message: string | undefined }) =>
  message === undefined ? undefined : (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
