export function buildWelcomeDraft(params: {
  accepterName: string;
  workspaceName: string;
}): string[] {
  const { accepterName, workspaceName } = params;
  return [
    `Hey ${accepterName}, welcome to ${workspaceName}! 🎉`,
    `We're really glad to have you on the team. Reply here whenever you need anything to get started.`,
  ];
}
