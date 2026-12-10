
import React from "react";

export const TEMPLATES = [
  {
    id: "store",
    name: "E-commerce Store",
    description: "Online store with product catalogue, cart, checkout and order history.",
    features: [
      "Product catalogue with search and filters",
      "Shopping cart",
      "Checkout and order history",
      "User authentication",
      "Admin product management"
    ],
    type: "Web Application",
    architecture: "Monolithic",
    stack: ["React", "Spring Boot", "MySQL"]
  },
  {
    id: "tasks",
    name: "Task Manager",
    description: "Kanban-style task board with projects, due dates and assignees.",
    features: [
      "Kanban board with drag-and-drop columns",
      "Projects and labels",
      "Due dates and reminders",
      "User authentication",
      "Activity history"
    ],
    type: "Web Application",
    architecture: "Monolithic",
    stack: ["React", "Node.js", "Express", "MongoDB"]
  },
  {
    id: "blog",
    name: "Blog / CMS",
    description: "Publishing platform with posts, categories, comments and an editor dashboard.",
    features: [
      "Rich-text post editor",
      "Categories and tags",
      "Comments with moderation",
      "Author dashboard",
      "SEO-friendly post pages"
    ],
    type: "Web Application",
    architecture: "Monolithic",
    stack: ["React", "Node.js", "Express", "MySQL"]
  },
  {
    id: "booking",
    name: "Booking System",
    description: "Appointment booking with availability calendar and confirmations.",
    features: [
      "Service and staff listings",
      "Availability calendar",
      "Booking and cancellation",
      "Email confirmations",
      "Admin schedule management"
    ],
    type: "Web Application",
    architecture: "Monolithic",
    stack: ["React", "Spring Boot", "MySQL"]
  },
  {
    id: "dashboard",
    name: "Analytics Dashboard",
    description: "KPI dashboard with charts, filters and CSV export.",
    features: [
      "KPI summary cards",
      "Interactive charts",
      "Date-range filters",
      "CSV export",
      "Role-based access"
    ],
    type: "Web Application",
    architecture: "Monolithic",
    stack: ["React", "Python", "Flask", "MySQL"]
  },
  {
    id: "api",
    name: "REST API Service",
    description: "Documented REST API for a restaurant menu and orders.",
    features: [
      "CRUD endpoints for menu items",
      "Order placement and status",
      "JWT authentication",
      "Input validation",
      "OpenAPI documentation"
    ],
    type: "API / Backend",
    architecture: "Monolithic",
    stack: ["Spring Boot", "MySQL"]
  }
];

export default function StartOptions() {
  return null;
}
