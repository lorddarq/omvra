const interfaces = [
  {
    title: 'A project\nplanner',
    description:
      'Like a project planner, this agent can read the tasks and dependencies, then suggest what to tackle next and explain what is blocked.',
  },
  {
    title: 'A careful\ncraftsperson',
    description:
      'Give it a clear job: “Fix the CSV export so accented names survive. Check the result and tell me what still needs attention.”',
  },
  {
    title: 'A thoughtful\nteammate',
    description:
      'Ask for a useful handoff: “Summarize the changes, list the checks you ran, and tell me what I should review.”',
  },
] as const

const AgentPrompts = () => {
  return (
    <section id="agent-prompts" className="bg-[#fbfaf8] py-24 md:py-28">
      <div className="landing-container">
        <div className="mx-auto max-w-[72rem]">
          <div className="mx-auto max-w-[46rem] text-center">
            <h2 className="text-balance text-[clamp(2.9rem,5vw,4rem)] font-medium leading-[1.04] tracking-[-0.05em] text-[#5b5966]">
              Give each agent a role to play
            </h2>
            <p className="mx-auto mt-7 max-w-[43rem] text-pretty text-lg leading-9 text-[#6d6a73] sm:text-[1.35rem]">
              Think of an agent persona like a teammate’s job description. Set its role and working
              instructions once, then Omvra brings that context along when you assign it a task.
              A planner, a careful craftsperson, or a thoughtful reviewer can each approach the work differently.
            </p>
          </div>

          <div className="mt-16 grid gap-6 md:grid-cols-3 md:gap-8">
            {interfaces.map((item) => (
              <article
                key={item.title}
                className="rounded-[1.75rem] bg-[linear-gradient(180deg,rgba(248,247,244,0.96)_0%,rgba(245,243,240,0.96)_100%)] px-8 py-8 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.02)]"
              >
                <div className="max-w-[18.7rem]">
                  <h3 className="whitespace-pre-line text-[2rem] font-medium leading-[1.15] tracking-[-0.05em] text-[#5b5966]">
                    {item.title}
                  </h3>
                  <p className="mt-6 text-base text-[#77737c]">
                    {item.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export default AgentPrompts
