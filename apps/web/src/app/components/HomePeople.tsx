"use client";

import { useEffect, useState } from "react";
import Link from "@/app/components/SiteLink";
import ResearcherAvatar from "@/app/components/ResearcherAvatar";
import type { FeaturedPerson } from "@/lib/home";

/** One person from each pool: the first when `random` is false (the build), else any. */
const pick = (pools: FeaturedPerson[][], random: boolean) =>
  pools.map((pool) => pool[random ? Math.floor(Math.random() * pool.length) : 0]);

/**
 * One researcher from each tier of paper count, most papers first. The page is built with the first of
 * each pool (so server and client render alike), then this visit's picks replace them.
 */
export default function HomePeople({ pools }: { pools: FeaturedPerson[][] }) {
  const [people, setPeople] = useState(() => pick(pools, false));
  useEffect(() => setPeople(pick(pools, true)), [pools]);

  return <ul className="home-people">{people.map((person) => <li key={person.id}>
    <ResearcherAvatar name={person.name}/>
    <div>
      <Link href={`/researchers/${person.id}`}>{person.name}</Link>
      {person.affiliation && <small>{person.affiliation}</small>}
      <p>
        {person.theme && <><i className="chip-dot" style={{ "--chip-color": person.color } as React.CSSProperties} aria-hidden="true"/>{person.theme}<span aria-hidden="true">·</span></>}
        {`${person.count} ${person.count === 1 ? "paper" : "papers"}`}
      </p>
    </div>
  </li>)}</ul>;
}
