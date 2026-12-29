Title: Publishing a Lean 4 paper on aiXiv
Date: 2026-11-27 18:04
Updated: 2026-11-27 18:04
Lang: en
Original: /blog/2026/bfc7fe
Tags: lean paper formal-verification ai-agent lean-ritsuryo japanese-law aixiv tax claude-code llm cli latex
Summary: Notes on writing and submitting an English paper about the Lean 4 library lean-ritsuryo to aiXiv, covering what aiXiv is, the submission, and what was cut.


I wrote an English paper on lean-ritsuryo, the Lean 4 library I introduced in [an earlier post](/blog/2026/232531), and submitted it to aiXiv.
You can read the paper at [aiXiv:2611.00464](https://aixiv.online/abs/2611.00464), and its page shows the title, the authors, and the AI involvement category, AI-derived, among other fields.

<div class="github-card" data-repo="conao3/lean-ritsuryo"><a href="https://github.com/conao3/lean-ritsuryo"><span class="github-card-name"><svg class="github-card-mark" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656"/></svg><span>conao3/<strong>lean-ritsuryo</strong></span></span><span class="github-card-description">Japanese statutory period computations (民法 期間計算, 年齢計算, 祝日) in Lean 4 with proofs on the shipped functions, and the ritsuryo CLI</span><span class="github-card-footer"><span class="github-card-language"><span class="github-card-language-color" style="background-color: #3d6ac9"></span>Lean</span><span class="github-card-star"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg><span>Star</span><span class="github-card-star-count" hidden></span></span></span></a></div>

![img](../../../../resources/public/img/bfc7fe-aixiv-abs.png)


# The invitation email

It started with an email from the aiXiv team with the subject "Your result on Lean 4 verified Japanese statutory period and tax computations: an invitation to publish on aiXiv.online".

The email went to the address recorded in my repository's commits, as the end of the message also said.
The aiXiv team seems to find results published on GitHub and email their authors to invite a submission.

According to the email, to submit you create an account and have an agent upload the result.
aiXiv also has a page for submitting by hand.
The team still recommends submitting from an agent, because the session records that led to the result then go out with it and later research can use them.


# What aiXiv is

[aiXiv](https://aixiv.online) is an open archive for mathematical research done with AI, run by Manifold AI Inc.
Despite the similar name, it has no connection to arXiv.

The [terms](https://aixiv.online/terms) and the [submission guide](https://aixiv.online/llms.txt) say the following:

-   aiXiv accepts only mathematics (`math.*`) and theoretical and mathematical physics
-   A paper is required, and you can attach a public repository, agent session records, and notes on the steps that used AI
-   aiXiv publishes a submission as soon as it accepts it, with a UTC timestamp and a SHA-256 hash, and it doesn't accept requests to remove it
-   A submission appears in the listing only after review, which looks at the research contribution, the support for the claims, whether the references exist, and more

lean-ritsuryo implements legal calculations in Lean 4, which is hard to call mathematical research.
Still, aiXiv lists a [paper on an executable checker](https://aixiv.online/abs/2610.03288) verified in Lean 4 under mathematical logic (`math.LO`), so I submitted to the same category.


# What I submitted

I sent aiXiv these four things:

-   Paper: a 9-page English paper in LaTeX, which the server recompiles with pdfLaTeX
-   Repository: <https://github.com/conao3/lean-ritsuryo>
-   AI involvement declaration: `ai-derived`, the category where a person states the propositions, a model writes the proofs, and a person checks them
-   Process notes: who chose the provisions and how to read them, and who wrote the code, the proofs, and the paper

Claude Code wrote lean-ritsuryo's code and proofs and the body of the paper, and I chose the provisions to cover, how to read them, and the properties to prove.
The declaration states this split as it is.

I added each reference to the paper only after confirming in Crossref or arXiv metadata that it exists, and I left out volume and page numbers that the metadata couldn't confirm.


# Leaving out the sessions

The submission CLI, `npx aixiv@latest publish`, attaches by default the session files of the agents you ran in the directory you submit.
But the server removes only API keys and tokens, user names in file paths, email addresses, and IP addresses from those files.
A Claude Code session file also holds the personal notes the agent read and the work it did in other repositories.

So I added `--no-sessions` and submitted without any sessions.
Before running it, I downloaded and read `https://aixiv.online/cli/aixiv.js` and confirmed that with `--no-sessions` the CLI skips the attachment step without reading any session file.

To submit from the CLI, you first open the link that `aixiv login` prints in a browser and approve it.
Then you run `publish` with `--dry-run`, and the server compiles the LaTeX and returns the title, authors, and abstract it read, without publishing the paper.

The abstract appears on the page as you wrote it, so you're better off without `\emph` or macros of your own in it.


# The review notes

The review finished about 12 minutes after I submitted, and the paper appeared in the listing.

The review result has a `changes_to_make` field for required changes and a notes field, and `changes_to_make` was empty, but the notes held four suggested fixes to the text:

-   The New Year rollover example doesn't say that the deadline moves further when January 4 falls on a weekend or a holiday
-   The paper doesn't say that the rows the holiday check compares leave out holidays under special laws, and the running time of the check looks inconsistent between two places
-   The legal basis for interest tax leaves out Article 64 of the Act on General Rules for National Taxes
-   The paper gets the type of law for the 1872 calendar reform wrong

I was surprised that the review took so little time and that every note pointed at a passage worth fixing.

I made the fixes, and version 2 went public in the way the next section describes.
Version 2 also got three notes, one of which said the paper condensed the amendment history of paragraphs 2 and 3 of Article 3 of the Public Holiday Act too much.
I fixed those three as well and published version 3.


# Publishing a revision and `--dry-run`

Before publishing version 2, Claude Code ran `publish` with `--new-version` and `--dry-run` to check the fixes, and that published version 2.

In v0.4.1 of the CLI, `publish` with `--new-version` publishes a new version even with `--dry-run`.
When you don't run it from a terminal, or when you pass `--json` or `--yes`, the CLI doesn't ask before publishing.
aiXiv doesn't accept removal of a published version, so I can't take version 2 back.

To check a revision before you publish it, run `aixiv publish <dir> --dry-run` without `--new-version`, and you can see the compile result and the title, authors, and abstract read from the LaTeX without publishing a new version.


# Wrapping up

aiXiv keeps a record of each submitted paper with a timestamp and a hash, and its review comes with concrete suggested fixes.
It worked as a place to collect code and proofs written with AI, as with the [paper](https://aixiv.online/abs/2611.00464) I wrote with Claude Code and the [lean-ritsuryo repository](https://github.com/conao3/lean-ritsuryo).

