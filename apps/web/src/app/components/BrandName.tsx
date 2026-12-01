/**
 * "CCN Hub": the CCN letters from CCN's official wordmark (painted in the text colour, see .brand-wordmark
 * in system.css), then "Hub" in a light weight, like the year in CCN's "CCN 2027".
 */
export default function BrandName() {
  return <strong className="brand-name"><span className="brand-wordmark" role="img" aria-label="CCN"/>Hub</strong>;
}
