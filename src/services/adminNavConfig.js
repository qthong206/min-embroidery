/**
 * adminNavConfig
 *
 * Centralized navigation configuration for Admin Portal.
 * Maps exact routes, labels, and icons required by the course syllabus.
 */

export const ADMIN_DEFAULT_PATH = "/admin/orders";

export const ADMIN_NAV_ITEMS = [
  {
    path: "/admin/orders",
    label: "Đơn hàng",
    icon: "orders",
    description: "Quản lý vòng đời và xử lý đơn đặt hàng",
    implemented: true,
  },
  {
    path: "/admin/products",
    label: "Sản phẩm",
    icon: "products",
    description: "Quản lý danh sách sản phẩm và biến thể",
    implemented: true,
  },
  {
    path: "/admin/categories",
    label: "Danh mục",
    icon: "categories",
    description: "Phân loại sản phẩm và kích cỡ",
    implemented: true,
  },
  {
    path: "/admin/sizes",
    label: "Kích thước",
    icon: "sizes",
    description: "Cấu hình kích cỡ tiêu chuẩn",
    implemented: false,
  },
  {
    path: "/admin/customers",
    label: "Khách hàng",
    icon: "customers",
    description: "Tra cứu thông tin và khách hàng thân thiết",
    implemented: true,
  },
  {
    path: "/admin/expenses",
    label: "Chi phí",
    icon: "expenses",
    description: "Theo dõi chi phí và dòng tiền",
    implemented: true,
  },
  {
    path: "/admin/dashboard",
    label: "Dashboard",
    icon: "dashboard",
    description: "Thống kê doanh số và tổng quan hoạt động",
    implemented: true,
  },
  {
    path: "/admin/recommendations",
    label: "Gợi ý AI",
    icon: "recommendations",
    description: "Hệ thống gợi ý sản phẩm thông minh",
    implemented: false,
  },
  {
    path: "/admin/chatbot",
    label: "Chatbot AI",
    icon: "chatbot",
    description: "Trợ lý hỗ trợ khách hàng tự động",
    implemented: false,
  },
];
