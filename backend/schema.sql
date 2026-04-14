CREATE TABLE blog_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    excerpt TEXT,
    content TEXT,
    cover_image_url TEXT,
    reading_minutes INTEGER NOT NULL DEFAULT 4,
    status TEXT NOT NULL DEFAULT 'published',
    created_at TEXT NOT NULL
  );;
CREATE TABLE booking_holds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service_id INTEGER NOT NULL,
    business_id INTEGER NOT NULL,
    customer_user_id INTEGER NOT NULL,
    staff_id INTEGER,
    resource_id INTEGER,
    booking_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(customer_user_id) REFERENCES users(id)
  );;
CREATE TABLE booking_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    actor_role TEXT NOT NULL,
    actor_user_id INTEGER,
    action TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES bookings(id)
  );;
CREATE TABLE bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    customer_user_id INTEGER NOT NULL,
    staff_id INTEGER,
    resource_id INTEGER,
    booking_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT,
    contact_name TEXT,
    contact_phone TEXT,
    contact_email TEXT,
    payment_method TEXT NOT NULL DEFAULT 'cash',
    payment_status TEXT NOT NULL DEFAULT 'unpaid',
    deposit_required INTEGER NOT NULL DEFAULT 0,
    deposit_amount INTEGER NOT NULL DEFAULT 0,
    amount_paid INTEGER NOT NULL DEFAULT 0,
    refund_amount INTEGER NOT NULL DEFAULT 0,
    cancellation_fee_amount INTEGER NOT NULL DEFAULT 0,
    payment_reference TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL, promotion_id INTEGER, promotion_code TEXT, discount_amount INTEGER NOT NULL DEFAULT 0, final_amount INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(customer_user_id) REFERENCES users(id),
    FOREIGN KEY(staff_id) REFERENCES staff(id),
    FOREIGN KEY(resource_id) REFERENCES resources(id)
  );;
CREATE TABLE businesses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    category TEXT NOT NULL,
    short_description TEXT,
    description TEXT,
    address TEXT,
    city TEXT,
    district TEXT,
    phone TEXT,
    email TEXT,
    website TEXT,
    opening_hours TEXT,
    logo_url TEXT,
    cover_image_url TEXT,
    store_code TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    suspension_reason TEXT,
    suspended_at TEXT,
    reactivated_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(owner_user_id) REFERENCES users(id)
  );;
CREATE TABLE contact_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL
  );;
CREATE TABLE faq_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
  );;
CREATE TABLE notification_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    channel TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    provider_response TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );;
CREATE TABLE notification_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    device_key TEXT NOT NULL,
    browser_label TEXT,
    permission_state TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_seen_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, device_key)
);;
CREATE TABLE notification_preferences (
    user_id INTEGER PRIMARY KEY,
    email_enabled INTEGER NOT NULL DEFAULT 1,
    sms_enabled INTEGER NOT NULL DEFAULT 0,
    browser_enabled INTEGER NOT NULL DEFAULT 1,
    booking_enabled INTEGER NOT NULL DEFAULT 1,
    payment_enabled INTEGER NOT NULL DEFAULT 1,
    system_enabled INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
);;
CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'general',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );;
CREATE TABLE partner_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    category TEXT NOT NULL,
    address TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT,
    website_reference TEXT,
    created_at TEXT NOT NULL
  , partner_user_id INTEGER, business_id INTEGER, approved_at TEXT);;
CREATE TABLE password_reset_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );;
CREATE TABLE payment_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    reference_code TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES bookings(id)
  );;
CREATE TABLE promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    service_id INTEGER,
    title TEXT NOT NULL,
    code TEXT UNIQUE NOT NULL,
    description TEXT,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_value INTEGER NOT NULL DEFAULT 0,
    max_discount INTEGER NOT NULL DEFAULT 0,
    min_order_amount INTEGER NOT NULL DEFAULT 0,
    applies_to TEXT NOT NULL DEFAULT 'business',
    usage_limit INTEGER NOT NULL DEFAULT 0,
    used_count INTEGER NOT NULL DEFAULT 0,
    starts_at TEXT,
    ends_at TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(service_id) REFERENCES services(id)
  );;
CREATE TABLE qa_test_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_role TEXT,
    suite_status TEXT NOT NULL DEFAULT 'queued',
    summary_json TEXT NOT NULL,
    results_json TEXT NOT NULL,
    environment_json TEXT,
    notes TEXT,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL,
    FOREIGN KEY(actor_user_id) REFERENCES users(id)
  );;
CREATE TABLE resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    zone TEXT,
    capacity INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    suspended_by_business INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    image_url TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id)
  );;
CREATE TABLE reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER UNIQUE NOT NULL,
    service_id INTEGER NOT NULL,
    customer_user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    content TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(booking_id) REFERENCES bookings(id),
    FOREIGN KEY(service_id) REFERENCES services(id),
    FOREIGN KEY(customer_user_id) REFERENCES users(id)
  );;
CREATE TABLE security_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    ip_address TEXT,
    details TEXT,
    created_at TEXT NOT NULL
);;
CREATE TABLE service_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT
  );;
CREATE TABLE services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    category_id INTEGER,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    summary TEXT,
    description TEXT,
    location_type TEXT NOT NULL DEFAULT 'tai-cua-hang',
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    price_min INTEGER NOT NULL DEFAULT 0,
    price_max INTEGER NOT NULL DEFAULT 0,
    booking_notes TEXT,
    target_customers TEXT,
    service_area TEXT,
    cover_image_url TEXT,
    service_meta_json TEXT,
    featured INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    suspended_by_business INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id),
    FOREIGN KEY(category_id) REFERENCES service_categories(id)
  );;
CREATE TABLE staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    specialty TEXT,
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    suspended_by_business INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY(business_id) REFERENCES businesses(id)
  );;
CREATE TABLE staff_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_id INTEGER NOT NULL,
    day_of_week INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(staff_id, day_of_week, start_time, end_time),
    FOREIGN KEY(staff_id) REFERENCES staff(id)
  );;
CREATE TABLE system_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_role TEXT,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    details TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(actor_user_id) REFERENCES users(id)
  );;
CREATE TABLE system_settings (
    key_name TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );;
CREATE TABLE testing_run_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    test_key TEXT NOT NULL,
    label TEXT NOT NULL,
    status TEXT NOT NULL,
    metric_ms INTEGER NOT NULL DEFAULT 0,
    detail TEXT,
    created_at TEXT NOT NULL
);;
CREATE TABLE testing_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    suite_status TEXT NOT NULL DEFAULT 'pending',
    notes TEXT,
    summary_json TEXT,
    exported_json TEXT,
    created_by_user_id INTEGER,
    created_at TEXT NOT NULL
);;
CREATE TABLE user_login_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    email TEXT,
    role TEXT,
    result TEXT NOT NULL DEFAULT 'success',
    ip_address TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );;
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL CHECK(role IN ('ADMIN', 'PARTNER', 'CUSTOMER')),
    avatar_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  , updated_at TEXT, last_login_at TEXT, last_login_ip TEXT, password_reset_required INTEGER NOT NULL DEFAULT 0, last_password_change_at TEXT, created_by_user_id INTEGER, portal_role TEXT, is_internal_staff INTEGER NOT NULL DEFAULT 0, linked_staff_id INTEGER, locked_until TEXT, login_failed_attempts INTEGER NOT NULL DEFAULT 0, suspended_by_business INTEGER NOT NULL DEFAULT 0);;
CREATE INDEX idx_bookings_business_date ON bookings(business_id, booking_date);;
CREATE INDEX idx_bookings_customer_date ON bookings(customer_user_id, booking_date);;
CREATE INDEX idx_bookings_staff_date ON bookings(staff_id, booking_date);;
CREATE INDEX idx_bookings_resource_date ON bookings(resource_id, booking_date);;
CREATE INDEX idx_booking_holds_slot ON booking_holds(business_id, booking_date, start_time, end_time, expires_at);;
CREATE INDEX idx_payment_transactions_booking ON payment_transactions(booking_id, created_at);;
CREATE INDEX idx_notification_deliveries_user ON notification_deliveries(user_id, created_at);;
CREATE INDEX idx_system_audit_logs_created_at ON system_audit_logs(created_at);;
CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens(user_id, used_at, expires_at);;
CREATE INDEX idx_promotions_business_status ON promotions(business_id, status, starts_at, ends_at);;
CREATE INDEX idx_promotions_code ON promotions(code);;
CREATE INDEX idx_user_login_events_user_created ON user_login_events(user_id, created_at DESC);;
CREATE INDEX idx_users_role_status ON users(role, status);;
CREATE INDEX idx_qa_test_runs_finished_at ON qa_test_runs(finished_at DESC);;
CREATE INDEX idx_notification_devices_user ON notification_devices(user_id, last_seen_at);;
CREATE INDEX idx_user_login_events_user ON user_login_events(user_id, created_at);;
CREATE INDEX idx_security_events_created ON security_events(created_at, event_type);;
CREATE INDEX idx_testing_runs_created ON testing_runs(created_at);;
CREATE INDEX idx_testing_run_items_run ON testing_run_items(run_id, status);;

-- Unified direct chat across customer / partner / staff / admin
CREATE TABLE IF NOT EXISTS chat_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'direct',
  subject TEXT,
  business_id INTEGER,
  booking_id INTEGER,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_by_user_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id),
  FOREIGN KEY (booking_id) REFERENCES bookings(id),
  FOREIGN KEY (created_by_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS chat_conversation_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  display_name TEXT,
  unread_count INTEGER NOT NULL DEFAULT 0,
  last_read_at TEXT,
  joined_at TEXT NOT NULL,
  UNIQUE (conversation_id, user_id),
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  sender_user_id INTEGER NOT NULL,
  sender_role TEXT NOT NULL,
  message TEXT NOT NULL,
  image_url TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id),
  FOREIGN KEY (sender_user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_chat_conversations_updated ON chat_conversations(updated_at, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_participants_user ON chat_conversation_participants(user_id, conversation_id, unread_count);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id, created_at);
