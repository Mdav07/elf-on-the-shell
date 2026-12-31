import { gateway, GatewayError, type Fetch } from "./gateway.ts";
import { ConflictError, type GitHubClient, type Issue, type PullRequest } from "./types.ts";

interface ApiIssue { number: number; title: string; body: string | null; labels: ({ name?: string } | string)[]; html_url: string; pull_request?: unknown }
interface ApiPull { number: number; title: string; state: "open" | "closed"; html_url: string; head: { ref: string; repo: { full_name: string } | null } }

const toIssue = (i: ApiIssue): Issue => ({
  number: i.number, title: i.title, body: i.body ?? "", url: i.html_url,
  labels: i.labels.map((l) => (typeof l === "string" ? l : l.name ?? "")),
});
const toPull = (p: ApiPull): PullRequest => ({ number: p.number, branch: p.head.ref, title: p.title, state: p.state, url: p.html_url });
const PAGE_SIZE = 100;
const MAX_PAGES = 50;
const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/** Works only on `allowedRepo`, whatever a chore or the model asks for. */
export function createGitHub({ baseUrl, allowedRepo, fetch }: { baseUrl: string; allowedRepo: string; fetch?: Fetch }): GitHubClient {
  const call = gateway("GitHub", baseUrl, fetch);
  const at = (repo: string) => {
    if (repo.toLowerCase() !== allowedRepo.toLowerCase()) throw new Error(`The elf may not touch ${repo}`);
    return `/repos/${encodePath(allowedRepo)}`;
  };
  /** False for forks, including deleted ones (null): an outsider picks those branch names. */
  const isOurs = (p: ApiPull) => p.head.repo?.full_name.toLowerCase() === allowedRepo.toLowerCase();
  const defaultBranch = async (repo: string) => (await call<{ default_branch: string }>("GET", at(repo))).default_branch;
  const headOf = async (repo: string, branch: string) =>
    (await call<{ object: { sha: string } }>("GET", `${at(repo)}/git/ref/heads/${encodePath(branch)}`)).object.sha;

  return {
    async listIssues(repo, label) {
      const query = new URLSearchParams({ state: "open", per_page: "50", ...(label ? { labels: label } : {}) });
      const issues = await call<ApiIssue[]>("GET", `${at(repo)}/issues?${query}`);
      return issues.filter((i) => !i.pull_request).map(toIssue); // GitHub lists pull requests as issues too.
    },
    async getIssue(repo, number) { return toIssue(await call<ApiIssue>("GET", `${at(repo)}/issues/${number}`)); },
    async listFiles(repo) {
      const branch = await defaultBranch(repo);
      const tree = await call<{ truncated: boolean; tree: { path: string; type: string }[] }>(
        "GET", `${at(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
      if (tree.truncated) throw new Error(`${repo} has too many files to list`);
      return tree.tree.filter((f) => f.type === "blob").map((f) => f.path);
    },
    async readFile(repo, path) {
      const file = await call<{ content?: string; encoding?: string }>("GET", `${at(repo)}/contents/${encodePath(path)}`);
      if (file.encoding !== "base64" || file.content === undefined) throw new Error(`${path} is not a readable file`);
      return Buffer.from(file.content, "base64").toString("utf8");
    },
    async findOpenPrs(repo, branch) {
      const query = new URLSearchParams({ state: "open", head: `${allowedRepo.split("/")[0]}:${branch}` });
      const pulls = await call<ApiPull[]>("GET", `${at(repo)}/pulls?${query}`);
      return pulls.filter((p) => isOurs(p) && p.head.ref === branch).map(toPull);
    },
    async listOpenPrs(repo) {
      const pulls: ApiPull[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        // Oldest first, so one opened meanwhile lands at the end instead of shifting the pages.
        const query = new URLSearchParams({ state: "open", sort: "created", direction: "asc", per_page: String(PAGE_SIZE), page: String(page) });
        const batch = await call<ApiPull[]>("GET", `${at(repo)}/pulls?${query}`);
        pulls.push(...batch);
        if (batch.length < PAGE_SIZE) return pulls.filter(isOurs).map(toPull);
      }
      throw new Error(`${repo} has too many open pull requests to list`);
    },
    async createBranch(repo, branch) {
      const sha = await headOf(repo, await defaultBranch(repo));
      try {
        await call("POST", `${at(repo)}/git/refs`, { ref: `refs/heads/${branch}`, sha });
      } catch (error) {
        if (error instanceof GatewayError && error.status === 422 && /already exists/i.test(error.message)) {
          throw new ConflictError(`Branch ${branch} exists`);
        }
        throw error;
      }
    },
    async commitFiles(repo, branch, message, files) {
      if (branch === await defaultBranch(repo)) throw new Error("The elf never commits to the default branch");
      const parent = await headOf(repo, branch);
      const { tree } = await call<{ tree: { sha: string } }>("GET", `${at(repo)}/git/commits/${parent}`);
      const newTree = await call<{ sha: string }>("POST", `${at(repo)}/git/trees`, {
        base_tree: tree.sha, tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })),
      });
      const commit = await call<{ sha: string }>("POST", `${at(repo)}/git/commits`, { message, tree: newTree.sha, parents: [parent] });
      await call("PATCH", `${at(repo)}/git/refs/heads/${encodePath(branch)}`, { sha: commit.sha, force: false });
    },
    async openPr(repo, { branch, title, body }) {
      return toPull(await call<ApiPull>("POST", `${at(repo)}/pulls`, { title, body, head: branch, base: await defaultBranch(repo) }));
    },
    async closePr(repo, number) { await call("PATCH", `${at(repo)}/pulls/${number}`, { state: "closed" }); },
  };
}
