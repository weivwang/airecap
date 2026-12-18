import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="home">
      <div className="pitch">
        <h1>没找到这张小票</h1>
        <Link className="mine" href="/">打一张我的小票</Link>
      </div>
    </main>
  );
}
