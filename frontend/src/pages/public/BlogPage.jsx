import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import SectionIntro from "../../components/SectionIntro";
import { getBlogMedia } from "../../utils/publicMedia";

const TOPICS = [
  "Tất cả",
  "Đặt lịch trực tuyến",
  "Quản trị dịch vụ",
  "Vận hành cửa hàng",
  "Trải nghiệm khách hàng",
  "Chuyển đổi số",
];

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function detectTopic(post) {
  const text = normalizeText([post.title, post.excerpt, post.content].join(" "));
  if (text.includes("khach hang") || text.includes("trai nghiem") || text.includes("giao dien")) return "Trải nghiệm khách hàng";
  if (text.includes("quan tri") || text.includes("dashboard") || text.includes("bao cao")) return "Quản trị dịch vụ";
  if (text.includes("booking") || text.includes("dat lich") || text.includes("khung gio")) return "Đặt lịch trực tuyến";
  if (text.includes("van hanh") || text.includes("nhan su") || text.includes("tai nguyen")) return "Vận hành cửa hàng";
  return "Chuyển đổi số";
}

function formatDate(value) {
  if (!value) return "Cập nhật gần đây";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Cập nhật gần đây";
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function readingTime(post) {
  if (post.reading_minutes) return post.reading_minutes;
  const length = String(post.content || post.excerpt || "").split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.round(length / 180) || 4);
}

function buildSummary(post, max = 180) {
  const text = String(post.excerpt || post.content || "").replace(/\s+/g, " ").trim();
  if (!text) return "Bài viết giúp bạn hiểu rõ hơn về cách tổ chức dịch vụ, tối ưu hành trình đặt lịch và nâng trải nghiệm khách hàng.";
  return text.length > max ? `${text.slice(0, max).trim()}...` : text;
}

export default function BlogPage() {
  const [posts, setPosts] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [topic, setTopic] = useState("Tất cả");
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    http
      .get("/public/blog")
      .then((response) => {
        const incoming = response.data.posts || [];
        setPosts(incoming);
        if (incoming.length) setSelectedId(incoming[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  const enriched = useMemo(
    () =>
      posts.map((post, index) => ({
        ...post,
        topic: detectTopic(post),
        cover: getBlogMedia(post),
        reading_minutes: readingTime(post),
        summary: buildSummary(post, index === 0 ? 220 : 132),
      })),
    [posts]
  );

  const stats = useMemo(() => {
    const totalMinutes = enriched.reduce((sum, item) => sum + Number(item.reading_minutes || 0), 0);
    const topics = new Set(enriched.map((item) => item.topic));
    return {
      total: enriched.length,
      topics: topics.size,
      minutes: totalMinutes,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const query = normalizeText(keyword);
    return enriched.filter((post) => {
      const haystack = normalizeText([post.title, post.excerpt, post.content, post.topic].join(" "));
      const matchKeyword = !query || haystack.includes(query);
      const matchTopic = topic === "Tất cả" || post.topic === topic;
      return matchKeyword && matchTopic;
    });
  }, [enriched, keyword, topic]);

  useEffect(() => {
    if (!filtered.length) {
      setSelectedId(null);
      return;
    }
    if (!filtered.some((item) => item.id === selectedId)) setSelectedId(filtered[0].id);
  }, [filtered, selectedId]);

  const featured = filtered.find((item) => item.id === selectedId) || filtered[0] || null;
  const secondary = filtered.filter((item) => item.id !== featured?.id);
  const highlighted = secondary.slice(0, 3);
  const remaining = secondary.slice(3);

  if (loading) return <LoadingState />;

  return (
    <div className="container page-space stack-list public-page-shell public-real-shell blog-premium-page">
      <section className="card blog-premium-hero reveal-up">
        <div className="blog-premium-hero__content">
          <SectionIntro
            eyebrow="Bài viết & cập nhật"
            title="Những nội dung hữu ích để tìm dịch vụ, đặt lịch và chăm sóc cửa hàng tốt hơn"
            description="Tổng hợp bài viết ngắn gọn, dễ đọc về trải nghiệm dịch vụ, cách đặt lịch và các lưu ý thực tế trong quá trình sử dụng."
          />

          <div className="blog-premium-hero__chips">
            <span className="chip">Bài viết dễ đọc</span>
            <span className="chip">Chủ đề rõ ràng</span>
            <span className="chip">Cập nhật thường xuyên</span>
          </div>

          <div className="blog-premium-search">
            <div className="blog-premium-search__field">
              <label htmlFor="blog-keyword">Tìm bài viết</label>
              <input
                id="blog-keyword"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm theo từ khóa, chủ đề hoặc dịch vụ bạn quan tâm..."
              />
            </div>

            <div className="blog-premium-search__field blog-premium-search__field--compact">
              <label htmlFor="blog-topic">Chủ đề</label>
              <select id="blog-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                {TOPICS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="blog-premium-hero__panel">
          <div className="blog-premium-panel__eyebrow">Tổng quan nhanh</div>
          <div className="blog-premium-panel__stats">
            <article>
              <strong>{stats.total}</strong>
              <span>bài viết</span>
            </article>
            <article>
              <strong>{stats.topics}</strong>
              <span>nhóm chủ đề</span>
            </article>
            <article>
              <strong>{stats.minutes}+</strong>
              <span>phút nội dung</span>
            </article>
          </div>

          <div className="blog-premium-panel__topics">
            {TOPICS.filter((item) => item !== "Tất cả").map((item) => (
              <button
                key={item}
                type="button"
                className={topic === item ? "active" : ""}
                onClick={() => setTopic(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="blog-premium-panel__note">
            <strong>Phù hợp nhất khi bạn đang muốn:</strong>
            <ul>
              <li>Tìm mẹo chọn dịch vụ phù hợp hơn.</li>
              <li>Biết thêm về quy trình đặt lịch trực tuyến.</li>
              <li>Cập nhật các thông tin mới từ hệ thống và đối tác.</li>
            </ul>
          </div>
        </div>
      </section>

      {featured ? (
        <section className="blog-premium-feature reveal-up">
          <div className="blog-premium-feature__main card">
            <div className="blog-premium-feature__media">
              <img src={featured.cover} alt={featured.title} />
            </div>
            <div className="blog-premium-feature__body">
              <div className="blog-premium-feature__meta">
                <span className="real-kicker">{featured.topic}</span>
                <span>{formatDate(featured.created_at)}</span>
                <span>{featured.reading_minutes} phút đọc</span>
              </div>
              <h2>{featured.title}</h2>
              <p>{featured.summary}</p>

              <div className="blog-premium-feature__snippet">
                {String(featured.content || featured.excerpt || "")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 420)}
                ...
              </div>

              <div className="blog-premium-feature__actions">
                <button type="button" className="button primary">
                  Đọc bài nổi bật
                </button>
                <button type="button" className="button secondary" onClick={() => setTopic(featured.topic)}>
                  Xem cùng chủ đề
                </button>
              </div>
            </div>
          </div>

          <aside className="blog-premium-feature__side card">
            <div className="blog-premium-side__head">
              <span className="real-kicker">Đọc tiếp nhanh</span>
              <h3>3 bài nên xem tiếp</h3>
            </div>

            <div className="blog-premium-side__list">
              {highlighted.length ? (
                highlighted.map((post, index) => (
                  <button key={post.id} type="button" className="blog-premium-side__item" onClick={() => setSelectedId(post.id)}>
                    <span className="blog-premium-side__order">0{index + 1}</span>
                    <div>
                      <strong>{post.title}</strong>
                      <p>{post.summary}</p>
                      <small>
                        {post.topic} • {post.reading_minutes} phút đọc
                      </small>
                    </div>
                  </button>
                ))
              ) : (
                <div className="blog-premium-empty-inline">Chưa có thêm bài viết phù hợp với bộ lọc hiện tại.</div>
              )}
            </div>
          </aside>
        </section>
      ) : null}

      <section className="card blog-premium-topics reveal-up">
        <div className="blog-premium-topics__head">
          <SectionIntro
            eyebrow="Chủ đề đang có"
            title="Chọn nhanh nhóm nội dung bạn muốn đọc"
            description="Giữ giao diện đọc ngắn gọn nhưng vẫn đủ định hướng để bạn đi nhanh tới đúng mảng đang cần xem."
          />
        </div>
        <div className="blog-premium-topics__grid">
          {TOPICS.filter((item) => item !== "Tất cả").map((item) => {
            const count = enriched.filter((post) => post.topic === item).length;
            return (
              <button
                key={item}
                type="button"
                className={`blog-premium-topic-card ${topic === item ? "active" : ""}`}
                onClick={() => setTopic(item)}
              >
                <span>{item}</span>
                <strong>{count} bài viết</strong>
                <small>Xem các bài cùng chủ đề</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card blog-premium-list reveal-up">
        <div className="blog-premium-list__head">
          <SectionIntro
            eyebrow="Danh sách bài viết"
            title="Nội dung mới cập nhật"
            description="Danh sách bài viết được sắp rõ tiêu đề và chủ đề để bạn tìm nhanh nội dung mình cần."
          />
          <div className="blog-premium-list__count">{filtered.length} bài đang hiển thị</div>
        </div>

        {filtered.length ? (
          <div className="blog-premium-grid">
            {filtered.map((post) => (
              <article key={post.id} className={`blog-premium-card ${featured?.id === post.id ? "is-featured" : ""}`}>
                <div className="blog-premium-card__image">
                  <img src={post.cover} alt={post.title} />
                </div>
                <div className="blog-premium-card__body">
                  <div className="blog-premium-card__meta">
                    <span>{post.topic}</span>
                    <span>{formatDate(post.created_at)}</span>
                  </div>
                  <h3>{post.title}</h3>
                  <p>{post.summary}</p>
                  <div className="blog-premium-card__footer">
                    <small>{post.reading_minutes} phút đọc</small>
                    <button type="button" onClick={() => setSelectedId(post.id)}>
                      Xem nhanh
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="blog-premium-empty">
            <strong>Chưa có bài viết phù hợp</strong>
            <p>Thử đổi từ khóa hoặc chọn lại chủ đề để xem thêm nội dung khác.</p>
          </div>
        )}
      </section>

      <section className="blog-premium-cta card reveal-up">
        <div>
          <span className="real-kicker">Muốn áp dụng ngay vào website</span>
          <h2>Khám phá dịch vụ, mô hình hợp tác hoặc liên hệ để triển khai website rõ ràng hơn</h2>
          <p>
            Blog giúp bạn hiểu hướng làm. Các trang dịch vụ và mô hình hợp tác sẽ giúp bạn đi tiếp tới phần chọn giải pháp phù hợp.
          </p>
        </div>
        <div className="blog-premium-cta__actions">
          <NavLink to="/services" className="button primary">
            Xem dịch vụ
          </NavLink>
          <NavLink to="/pricing" className="button secondary">
            Xem mô hình hợp tác
          </NavLink>
        </div>
      </section>
    </div>
  );
}
