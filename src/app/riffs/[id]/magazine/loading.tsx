// The magazine opens on a full-screen dark cover, so the wait is dark too
// (the riff page's own loading screen would flash its nav bar and cards).
export default function MagazineLoading() {
  return (
    <div
      role="status"
      aria-label="Loading magazine"
      style={{ minHeight: "100vh", backgroundColor: "#000000" }}
    />
  );
}
