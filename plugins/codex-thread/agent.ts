// Workbench pins the first argument to the target thread, even when the worker tries a fresh launch.
const codex = (await import('__WORKBENCH_CODEX_ADAPTER__')).default;

export default {
  command(turn: Parameters<typeof codex.command>[0]) {
    const thread = turn.command?.[0]?.toLowerCase();
    if (!thread || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(thread))
      throw new Error('请填写有效的 Codex 会话 ID');
    return codex.command({ ...turn, resume: thread });
  },
  read(stdout: string, code: number | null, stderr: string) {
    const {sessionUsage, ...result} = codex.read(stdout, code, stderr);
    return {...result, usage: sessionUsage};
  },
  link: codex.link,
  check: codex.check,
};
