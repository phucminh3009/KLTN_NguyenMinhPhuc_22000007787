import { useEffect, useMemo, useRef, useState } from "react";
import { http } from "../../api/http";
import { getRole, isAuthed } from "../../app/auth";
import WorkspaceModal from "../WorkspaceModal";

function createDefaultForm(initialDate = "") {
  return {
    booking_date: initialDate,
    start_time: "",
    note: "",
    staff_id: "",
    resource_id: "",
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    payment_method: "",
    promotion_code: "",
    hold_id: null,
  };
}

const STEPS = [
  { id: 1, label: "Đặt lịch" },
  { id: 2, label: "Thanh toán" },
];

function formatMoney(value) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(value || 0))}₫`;
}

function formatTime(value) {
  return String(value || "").slice(0, 5);
}

function formatServicePrice(service) {
  const min = Number(service?.price_min || 0);
  const max = Number(service?.price_max || 0);
  const displayValue = max || min || 0;
  if (!min || !max || min === max) return formatMoney(displayValue);
  return `${formatMoney(min)} - ${formatMoney(max)}`;
}

function paymentMethodLabel(value) {
  if (value === "vnpay") return "VNPay";
  if (value === "bank_transfer") return "Chuyển khoản";
  return "Tiền mặt";
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isFutureSlot(bookingDate, startTime) {
  if (!bookingDate || !startTime) return true;
  const today = getLocalDateString();
  if (bookingDate !== today) return true;
  const [hour, minute] = String(startTime).split(":").map((value) => Number(value || 0));
  const slotDate = new Date();
  slotDate.setHours(hour, minute, 0, 0);
  return slotDate.getTime() > Date.now();
}

export default function ServiceBookingModal({ open, onClose, serviceData, initialBookingDate = "" }) {
  const normalizedInitialDate = /^\d{4}-\d{2}-\d{2}$/.test(String(initialBookingDate || "")) ? String(initialBookingDate) : "";
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => createDefaultForm(normalizedInitialDate));
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [availability, setAvailability] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [holdInfo, setHoldInfo] = useState(null);
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [promotionHints, setPromotionHints] = useState([]);
  const [recommendedPromotion, setRecommendedPromotion] = useState(null);
  const [pricingPreview, setPricingPreview] = useState(null);
  const [slotPanelOpen, setSlotPanelOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [bookingCreated, setBookingCreated] = useState(false);
  const submitLockRef = useRef(false);
  const holdRequestRef = useRef(null);
  const holdRequestKeyRef = useRef("");
  const holdRequestIdRef = useRef(0);
  const bookingFinalizedRef = useRef(false);

  const service = serviceData?.service;
  const staffList = serviceData?.staff || [];
  const resourceList = serviceData?.resources || [];
  const serviceRef = service?.slug || service?.id;
  const isCustomerAuthed = isAuthed() && getRole() === "CUSTOMER";

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setForm(createDefaultForm(normalizedInitialDate));
    setMessage("");
    setAvailability([]);
    setHoldInfo(null);
    setPaymentInfo(null);
    setPromotionHints([]);
    setRecommendedPromotion(null);
    setPricingPreview(null);
    setSlotPanelOpen(false);
    setBookingCreated(false);
    submitLockRef.current = false;
    holdRequestRef.current = null;
    holdRequestKeyRef.current = "";
    bookingFinalizedRef.current = false;
  }, [open, serviceRef, normalizedInitialDate]);

  useEffect(() => {
    if (!open) return;
    if (!isCustomerAuthed) {
      setCurrentUser(null);
      return;
    }
    http
      .get("/me")
      .then((response) => setCurrentUser(response.data?.user || null))
      .catch(() => setCurrentUser(null));
  }, [open, isCustomerAuthed]);

  useEffect(() => {
    if (!open || !form.booking_date || !serviceRef) return;
    setLoadingSlots(true);
    http
      .get(`/public/services/${serviceRef}/availability`, { params: { date: form.booking_date } })
      .then((response) => setAvailability(response.data.items || []))
      .catch(() => setAvailability([]))
      .finally(() => setLoadingSlots(false));
  }, [open, serviceRef, form.booking_date]);

  useEffect(() => {
    if (!open || !serviceRef) return;
    http
      .get(`/public/services/${serviceRef}/active-promotions`)
      .then((response) => {
        setPromotionHints(response.data?.items || []);
        setRecommendedPromotion(response.data?.recommended || null);
      })
      .catch(() => {
        setPromotionHints([]);
        setRecommendedPromotion(null);
      });
  }, [open, serviceRef]);

  useEffect(() => {
    if (!open || !serviceRef) return;
    const code = String(form.promotion_code || '').trim();
    if (!code) {
      setPricingPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      http
        .post(`/public/services/${serviceRef}/promotion-preview`, { code })
        .then((response) => setPricingPreview(response.data?.pricing || null))
        .catch(() => setPricingPreview({ error: 'Mã ưu đãi chưa hợp lệ hoặc không còn hiệu lực.' }));
    }, 250);
    return () => clearTimeout(timer);
  }, [open, serviceRef, form.promotion_code]);

  const visibleAvailability = useMemo(
    () => availability.filter((slot) => isFutureSlot(form.booking_date, slot.start_time)),
    [availability, form.booking_date]
  );

  useEffect(() => {
    if (!open || !form.booking_date || !visibleAvailability.length) return;
    const stillAvailable = visibleAvailability.some((slot) => String(slot.start_time) === String(form.start_time));
    if (!stillAvailable && form.start_time) {
      setForm((prev) => ({ ...prev, start_time: "", staff_id: "", resource_id: "", hold_id: null }));
      setHoldInfo(null);
    }
  }, [open, form.booking_date, form.start_time, visibleAvailability]);

  const depositSummary = useMemo(() => {
    if (!paymentInfo) return null;
    return {
      ref: paymentInfo.payment_reference,
      amount: formatMoney(paymentInfo.deposit_amount || 0),
    };
  }, [paymentInfo]);

  const availabilityMap = useMemo(() => {
    const map = new Map();
    visibleAvailability.forEach((slot) => {
      map.set(String(slot.start_time), slot);
    });
    return map;
  }, [visibleAvailability]);

  const selectedSlot = useMemo(() => availabilityMap.get(String(form.start_time)) || null, [availabilityMap, form.start_time]);

  function buildHoldKey(payload) {
    return JSON.stringify({
      service_id: Number(payload?.service_id || 0),
      booking_date: payload?.booking_date || "",
      start_time: payload?.start_time || "",
      staff_id: payload?.staff_id ? Number(payload.staff_id) : null,
      resource_id: payload?.resource_id ? Number(payload.resource_id) : null,
    });
  }

  async function createHold(payload) {
    if (!isCustomerAuthed) return null;

    const requestKey = buildHoldKey(payload);
    if (holdRequestRef.current && holdRequestKeyRef.current === requestKey) {
      return holdRequestRef.current;
    }

    const requestId = holdRequestIdRef.current + 1;
    holdRequestIdRef.current = requestId;
    holdRequestKeyRef.current = requestKey;

    const requestPromise = http
      .post("/customer/booking-holds", payload)
      .then((response) => {
        if (bookingFinalizedRef.current) return response.data || null;
        if (holdRequestIdRef.current === requestId) {
          if (response.data?.hold_id) {
            setHoldInfo(response.data);
          } else {
            setHoldInfo(null);
          }
        }
        return response.data || null;
      })
      .catch((holdError) => {
        if (bookingFinalizedRef.current) return null;
        if (holdRequestIdRef.current !== requestId) return null;
        setHoldInfo(null);
        setMessage(holdError.response?.data?.message || "Không thể giữ chỗ tạm cho khung giờ này.");
        if (form.booking_date && serviceRef) {
          http
            .get(`/public/services/${serviceRef}/availability`, { params: { date: form.booking_date } })
            .then((response) => setAvailability(response.data.items || []))
            .catch(() => undefined);
        }
        return null;
      })
      .finally(() => {
        if (holdRequestIdRef.current === requestId) {
          holdRequestRef.current = null;
          holdRequestKeyRef.current = "";
        }
      });

    holdRequestRef.current = requestPromise;
    return requestPromise;
  }

  async function handleBooking(event) {
    event.preventDefault();
    if (submitLockRef.current || bookingCreated) return;
    if (!service) return;
    if (!isCustomerAuthed) {
      setMessage("Vui lòng đăng nhập bằng tài khoản khách hàng để gửi lịch hẹn.");
      return;
    }
    if (!form.booking_date || !form.start_time) {
      setMessage("Bạn cần chọn lại ngày và khung giờ hợp lệ trước khi xác nhận.");
      return;
    }
    if (!form.payment_method) {
      setMessage("Vui lòng chọn phương thức thanh toán trước khi bấm đặt lịch.");
      return;
    }

    submitLockRef.current = true;
    bookingFinalizedRef.current = false;
    setSubmitting(true);
    setMessage("");
    setPaymentInfo(null);

    try {
      const holdPayload = {
        service_id: service.id,
        booking_date: form.booking_date,
        start_time: form.start_time,
        staff_id: form.staff_id || null,
        resource_id: form.resource_id || null,
      };
      let activeHold = holdInfo?.hold_id ? holdInfo : null;
      if (!activeHold && form.booking_date && form.start_time) {
        activeHold = await createHold(holdPayload);
        if (!activeHold && !form.hold_id) {
          return;
        }
      }

      const response = await http.post("/customer/bookings", {
        ...form,
        contact_name: currentUser?.name || form.contact_name,
        contact_phone: currentUser?.phone || form.contact_phone,
        contact_email: currentUser?.email || form.contact_email,
        service_id: service.id,
        staff_id: form.staff_id || null,
        resource_id: form.resource_id || null,
        hold_id: activeHold?.hold_id || form.hold_id || null,
      });

      bookingFinalizedRef.current = true;
      holdRequestIdRef.current += 1;
      holdRequestRef.current = null;
      holdRequestKeyRef.current = "";

      const returnedBooking = response.data?.booking || null;
      if (returnedBooking?.booking_date && returnedBooking?.start_time) {
        setForm((prev) => ({
          ...prev,
          booking_date: returnedBooking.booking_date,
          start_time: returnedBooking.start_time,
          staff_id: returnedBooking.staff_id ? String(returnedBooking.staff_id) : prev.staff_id,
          resource_id: returnedBooking.resource_id ? String(returnedBooking.resource_id) : prev.resource_id,
          hold_id: null,
        }));
      }

      setMessage(response.data.message || "Đặt lịch thành công.");
      setPaymentInfo(response.data.payment || null);
      setHoldInfo(null);
      setBookingCreated(true);
      setStep(2);
    } catch (bookingError) {
      bookingFinalizedRef.current = false;
      setMessage(bookingError.response?.data?.message || "Không thể tạo lịch hẹn.");
      if (form.booking_date && serviceRef) {
        http
          .get(`/public/services/${serviceRef}/availability`, { params: { date: form.booking_date } })
          .then((response) => setAvailability(response.data.items || []))
          .catch(() => undefined);
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  async function applySlot(slot) {
    if (!service) return;
    const nextState = {
      ...form,
      start_time: slot.start_time,
      staff_id: slot.staff_options?.[0]?.id ? String(slot.staff_options[0].id) : form.staff_id,
      resource_id: slot.available_resources?.[0]?.id ? String(slot.available_resources[0].id) : form.resource_id,
      hold_id: null,
    };
    setForm(nextState);
    setPaymentInfo(null);

    if (!isCustomerAuthed) return;
    const hold = await createHold({
      service_id: service.id,
      booking_date: form.booking_date,
      start_time: slot.start_time,
      staff_id: nextState.staff_id || null,
      resource_id: nextState.resource_id || null,
    });
    if (hold?.hold_id) {
      setForm((prev) => ({ ...prev, hold_id: hold.hold_id }));
      setMessage(`Đã giữ chỗ tạm đến ${new Date(hold.expires_at).toLocaleTimeString("vi-VN")}.`);
    }
    setSlotPanelOpen(false);
  }

  function goNext() {
    if (!form.booking_date || !form.start_time) {
      setMessage("Bạn cần chọn ngày và khung giờ trước khi sang bước thanh toán.");
      return;
    }
    if (form.start_time && !availabilityMap.has(String(form.start_time))) {
      setMessage("Khung giờ bạn chọn không còn trống. Vui lòng chọn lại trong danh sách đang mở.");
      return;
    }
    setMessage("");
    setStep(2);
  }

  function goBack() {
    setMessage("");
    if (bookingCreated) return;
    setStep(1);
  }

  return (
    <WorkspaceModal
      open={open && Boolean(service)}
      onClose={onClose}
      size="lg"
      title={service ? `Đặt lịch: ${service.title}` : "Đặt lịch dịch vụ"}
      subtitle="Quy trình 2 bước: đặt lịch → thanh toán"
    >
      {service ? (
        <form className="market-booking-modal market-booking-modal--compact" onSubmit={handleBooking}>
          <div className="market-booking-steps market-booking-steps--two">
            {STEPS.map((item) => (
              <div
                key={item.id}
                className={`market-booking-steps__item ${step === item.id ? "active" : ""} ${step > item.id || (bookingCreated && item.id === 2) ? "done" : ""}`}
              >
                <span>{item.id}</span>
                <strong>{item.label}</strong>
              </div>
            ))}
          </div>

          {step === 1 ? (
            <section className="market-booking-stage market-booking-stage--compact market-booking-stage--ultra-compact">
              <div className="market-panel-head market-panel-head--compact-tight">
                <h3>Chọn lịch hẹn</h3>
                <span>Chọn ngày trước, sau đó bấm vào khung giờ để mở lịch còn trống.</span>
              </div>

              <div className="market-booking-layout-grid market-booking-layout-grid--compact market-booking-layout-grid--tight">
                <div className="market-booking-layout-grid__main">
                  <div className="market-form-grid market-form-grid--compact-booking">
                    <label>
                      <span>Ngày muốn đặt</span>
                      <input
                        type="date"
                        min={getLocalDateString()}
                        value={form.booking_date}
                        onChange={(event) => {
                          setForm((prev) => ({ ...prev, booking_date: event.target.value, hold_id: null, start_time: "" }));
                          setHoldInfo(null);
                          setPaymentInfo(null);
                          setSlotPanelOpen(false);
                        }}
                        required
                      />
                    </label>

                    <div className="market-slot-trigger-wrap">
                      <span>Khung giờ</span>
                      <button
                        type="button"
                        className={`market-slot-trigger ${slotPanelOpen ? "is-open" : ""} ${form.start_time ? "is-selected" : ""}`}
                        onClick={() => form.booking_date && setSlotPanelOpen((prev) => !prev)}
                        disabled={!form.booking_date}
                      >
                        <strong>{form.start_time ? formatTime(form.start_time) : "Chọn khung giờ"}</strong>
                        <span>
                          {!form.booking_date
                            ? "Chọn ngày trước"
                            : slotPanelOpen
                              ? "Thu gọn danh sách"
                              : form.start_time
                                ? "Bấm để đổi giờ"
                                : "Bấm để xem giờ trống"}
                        </span>
                      </button>
                    </div>

                    <label>
                      <span>Nhân sự ưu tiên</span>
                      <select value={form.staff_id} onChange={(event) => setForm((prev) => ({ ...prev, staff_id: event.target.value, hold_id: null }))}>
                        <option value="">Để cửa hàng sắp xếp</option>
                        {staffList.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.name}{person.specialty ? ` • ${person.specialty}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span>Tài nguyên phục vụ</span>
                      <select value={form.resource_id} onChange={(event) => setForm((prev) => ({ ...prev, resource_id: event.target.value, hold_id: null }))}>
                        <option value="">Để cửa hàng chuẩn bị</option>
                        {resourceList.map((resource) => (
                          <option key={resource.id} value={resource.id}>
                            {resource.name}{resource.zone ? ` • ${resource.zone}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="market-form-grid__full">
                      <span>Ghi chú thêm</span>
                      <textarea rows="2" value={form.note} onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))} placeholder="Thêm yêu cầu nếu cần." />
                    </label>
                  </div>

                  {form.start_time ? (
                    <div className="market-selected-slot-bar">
                      <strong>Đã chọn: {formatTime(form.start_time)}</strong>
                      <span>{selectedSlot ? `${selectedSlot.staff_options?.length || 0} nhân sự • ${selectedSlot.available_resources?.length || 0} tài nguyên` : "Khung giờ đã được chọn"}</span>
                      <button type="button" className="button secondary button-compact" onClick={() => setSlotPanelOpen((prev) => !prev)}>
                        {slotPanelOpen ? "Ẩn giờ trống" : "Đổi giờ"}
                      </button>
                    </div>
                  ) : null}

                  {slotPanelOpen ? (
                    <div className="market-slot-picker market-slot-picker--compact-open">
                      <div className="market-panel-head compact market-panel-head--compact-tight">
                        <h3>Khung giờ còn trống</h3>
                        <span>{loadingSlots ? "Đang tải..." : `${visibleAvailability.length} lựa chọn`}</span>
                      </div>
                      {!form.booking_date ? <p className="service-detail-v2-muted">Chọn ngày trước để xem lịch khả dụng.</p> : null}
                      {form.booking_date && !loadingSlots && !visibleAvailability.length ? <p className="service-detail-v2-muted">Không còn khung giờ phù hợp cho ngày bạn chọn.</p> : null}
                      <div className="market-slot-grid market-slot-grid--scroll market-slot-grid--compact-height">
                        {visibleAvailability.map((slot) => (
                          <button
                            type="button"
                            key={`${slot.start_time}-${slot.end_time}`}
                            className={`market-slot-card ${form.start_time === slot.start_time ? "active" : ""}`}
                            onClick={() => applySlot(slot)}
                          >
                            <strong>{formatTime(slot.start_time)}</strong>
                            <span>{slot.staff_options?.length || 0} nhân sự</span>
                            <span>{slot.available_resources?.length || 0} tài nguyên</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                <aside className="market-booking-layout-grid__side market-booking-layout-grid__side--compact">
                  <div className="market-summary-box market-summary-box--soft market-summary-box--compact-card">
                    <strong>Tóm tắt nhanh</strong>
                    <span>{service.title}</span>
                    <span>{service.business_name}</span>
                    <span>{formatServicePrice(service)}</span>
                    <span>{service.duration_minutes || 60} phút</span>
                  </div>

                  {holdInfo?.expires_at ? (
                    <div className="market-note-box market-note-box--compact">
                      <strong>Đang giữ chỗ tạm</strong>
                      <p>Giữ đến {new Date(holdInfo.expires_at).toLocaleTimeString("vi-VN")}.</p>
                    </div>
                  ) : null}

                  {!isCustomerAuthed ? (
                    <div className="market-note-box market-note-box--compact">
                      <strong>Cần đăng nhập khách hàng</strong>
                      <p>Đăng nhập trước khi xác nhận thanh toán.</p>
                    </div>
                  ) : null}
                </aside>
              </div>
            </section>
          ) : null}

          {step === 2 ? (
            <section className="market-booking-stage market-booking-stage--compact">
              <div className="market-panel-head">
                <h3>{bookingCreated ? "Đặt lịch thành công" : "Xác nhận & thanh toán"}</h3>
                <span>{bookingCreated ? "Theo dõi lịch hẹn hoặc tiếp tục thanh toán ngay trên bước này." : "Kiểm tra lại thông tin và chọn hình thức thanh toán phù hợp."}</span>
              </div>

              <div className="market-confirm-grid market-confirm-grid--compact">
                <div className="market-summary-box market-summary-box--strong">
                  <strong>{service.title}</strong>
                  <span>{service.business_name}</span>
                  <span>{form.booking_date || "Chưa chọn ngày"} · {formatTime(form.start_time)}</span>
                  <span>{selectedSlot ? `${selectedSlot.staff_options?.length || 0} nhân sự khả dụng` : "Cửa hàng sẽ xác nhận lại"}</span>
                  <span>{pricingPreview?.promotion ? `${formatMoney(pricingPreview.final_amount || 0)} sau ưu đãi` : formatServicePrice(service)}</span>
                  {pricingPreview?.promotion ? <span>Giảm {formatMoney(pricingPreview.discount_amount || 0)} với mã {pricingPreview.promotion.code}</span> : null}
                </div>

                <div className="market-form-grid">
                  <label className="market-form-grid__full">
                    <span>Phương thức thanh toán</span>
                    <select
                      value={form.payment_method}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((prev) => ({ ...prev, payment_method: value }));
                        if (message === "Vui lòng chọn phương thức thanh toán trước khi bấm đặt lịch.") {
                          setMessage("");
                        }
                      }}
                    >
                      <option value="">Chọn phương thức thanh toán</option>
                      <option value="vnpay">VNPay</option>
                      <option value="bank_transfer">Chuyển khoản</option>
                      <option value="cash">Tiền mặt</option>
                    </select>
                  </label>

                  <label className="market-form-grid__full">
                    <span>Mã ưu đãi</span>
                    <div className="market-promo-row">
                      <input
                        value={form.promotion_code}
                        onChange={(event) => setForm((prev) => ({ ...prev, promotion_code: event.target.value.toUpperCase() }))}
                        placeholder={recommendedPromotion?.code ? `Gợi ý: ${recommendedPromotion.code}` : 'Nhập mã giảm giá nếu có'}
                      />
                      {recommendedPromotion?.code && !String(form.promotion_code || '').trim() ? (
                        <button
                          type="button"
                          className="button secondary button-compact"
                          onClick={() => setForm((prev) => ({ ...prev, promotion_code: recommendedPromotion.code }))}
                        >
                          Áp mã gợi ý
                        </button>
                      ) : null}
                    </div>
                    {recommendedPromotion?.code && !String(form.promotion_code || '').trim() ? (
                      <small className="service-detail-v2-muted">Hệ thống thấy cửa hàng đang có ưu đãi {recommendedPromotion.code}. Bạn có muốn áp để giảm {formatMoney(recommendedPromotion.discount_amount || 0)} không?</small>
                    ) : null}
                    {pricingPreview?.promotion ? (
                      <small className="service-detail-v2-muted">Đã áp {pricingPreview.promotion.code}: giảm {formatMoney(pricingPreview.discount_amount || 0)}, còn {formatMoney(pricingPreview.final_amount || service?.price_min || 0)}.</small>
                    ) : pricingPreview?.error ? (
                      <small className="service-detail-v2-muted">{pricingPreview.error}</small>
                    ) : null}
                    {promotionHints.length ? (
                      <div className="market-promo-suggestion-list">
                        {promotionHints.slice(0, 2).map((promo) => (
                          <button key={promo.id} type="button" className="market-promo-chip" onClick={() => setForm((prev) => ({ ...prev, promotion_code: promo.code }))}>
                            {promo.code} · giảm {formatMoney(promo.discount_amount || 0)}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </label>

                  {currentUser ? (
                    <div className="market-note-box market-form-grid__full">
                      <strong>{currentUser.name || "Khách hàng"}</strong>
                      <p>{currentUser.phone || "Chưa cập nhật số điện thoại"}</p>
                      <p>{currentUser.email || "Chưa cập nhật email"}</p>
                    </div>
                  ) : (
                    <>
                      <label>
                        <span>Họ tên</span>
                        <input value={form.contact_name} onChange={(event) => setForm((prev) => ({ ...prev, contact_name: event.target.value }))} placeholder="Người sử dụng dịch vụ" />
                      </label>
                      <label>
                        <span>Điện thoại</span>
                        <input value={form.contact_phone} onChange={(event) => setForm((prev) => ({ ...prev, contact_phone: event.target.value }))} placeholder="09xx xxx xxx" />
                      </label>
                      <label className="market-form-grid__full">
                        <span>Email</span>
                        <input type="email" value={form.contact_email} onChange={(event) => setForm((prev) => ({ ...prev, contact_email: event.target.value }))} placeholder="email@example.com" />
                      </label>
                    </>
                  )}
                </div>
              </div>

              {depositSummary ? (
                <div className="market-note-box">
                  <strong>{paymentInfo.provider === "vnpay" ? "Thanh toán đặt cọc" : "Thông tin chuyển khoản"}</strong>
                  <p>Mã tham chiếu: {depositSummary.ref}</p>
                  <p>Số tiền: {depositSummary.amount}</p>
                  {paymentInfo.provider === "vnpay" && paymentInfo.payment_url ? (
                    <button type="button" className="button primary button-compact" onClick={() => { window.location.href = paymentInfo.payment_url; }}>
                      Thanh toán ngay
                    </button>
                  ) : (
                    <>
                      {paymentInfo.qr_url ? <img src={paymentInfo.qr_url} alt="QR chuyển khoản" className="service-detail-v2-qr" /> : null}
                      <p>{paymentInfo.bank_code} • {paymentInfo.bank_account_number}</p>
                    </>
                  )}
                </div>
              ) : null}
            </section>
          ) : null}

          {message ? (
            <div className={`inline-message ${message.includes("thành công") || message.includes("Đã giữ") || message.includes("đã được tạo") ? "success" : "error"}`}>
              {message}
            </div>
          ) : null}

          <div className="market-booking-modal__footer">
            {bookingCreated ? (
              <>
                <button type="button" className="button secondary" onClick={onClose}>Đóng</button>
                <button type="button" className="button primary" onClick={() => window.location.assign("/customer/bookings")}>Xem lịch của tôi</button>
              </>
            ) : step === 1 ? (
              <>
                <button type="button" className="button secondary" onClick={onClose}>Đóng</button>
                <button type="button" className="button primary" onClick={goNext}>Tiếp tục</button>
              </>
            ) : (
              <>
                <button type="button" className="button secondary" onClick={goBack} disabled={submitting}>Quay lại</button>
                <button type="submit" className="button primary" disabled={submitting || !isCustomerAuthed || !form.payment_method}>
                  {submitting ? "Đang gửi yêu cầu..." : "Xác nhận đặt lịch"}
                </button>
              </>
            )}
          </div>
        </form>
      ) : null}
    </WorkspaceModal>
  );
}
