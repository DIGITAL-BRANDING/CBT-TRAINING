import { boardImages, type ResultBoard } from './result-services';

export function BoardLogo({ board }: { board: ResultBoard }) {
  return <img className="board-logo-image" src={boardImages[board].logo} alt="" width="40" height="40" decoding="async"/>;
}

export function CheckerSample({ board }: { board: ResultBoard }) {
  const sample = boardImages[board].sample;
  return sample ? <figure className="checker-sample">
    <img src={sample} alt={board + ' result checker sample'} loading="lazy" decoding="async"/>
    <figcaption>{board} sample</figcaption>
  </figure> : null;
}
