import { Navigate, createHashRouter } from "react-router-dom";

import { AppErrorBoundary } from "../errors/AppErrorBoundary";
import { CompleteProfileRoute } from "../guards/CompleteProfileRoute";
import { ProtectedRoute } from "../guards/ProtectedRoute";
import { AppLayout } from "../layouts/AppLayout";
import { AboutPage } from "../../features/about/pages/AboutPage";
import { AssessmentsPage } from "../../features/assessments/pages/AssessmentsPage";
import { LoginPage } from "../../features/auth/pages/LoginPage";
import { DashboardPage } from "../../features/dashboard/DashboardPage";
import { JobsPage } from "../../features/jobs/pages/JobsPage";
import { LearningPage } from "../../features/learning/LearningPage";
import { ProfilePage } from "../../features/profile/pages/ProfilePage";
import { ResumeBuilderRoute } from "../../features/resume/pages/ResumeBuilderRoute";
import { PublicResumePage } from "../../features/resume/pages/PublicResumePage";

export const router = createHashRouter([
  {
    path: "/login",
    element: <LoginPage />,
    errorElement: <AppErrorBoundary />,
  },
  {
    path: "/public-resume/:slug",
    element: <PublicResumePage />,
    errorElement: <AppErrorBoundary />,
  },
  {
    element: <ProtectedRoute />,
    errorElement: <AppErrorBoundary />,
    children: [
      {
        path: "/",
        element: <AppLayout />,
        errorElement: <AppErrorBoundary />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          { path: "dashboard", element: <DashboardPage /> },
          {
            element: <CompleteProfileRoute />,
            children: [
              { path: "resume", element: <ResumeBuilderRoute /> },
            ],
          },
          { path: "members", element: <JobsPage /> },
          { path: "analytics", element: <AssessmentsPage /> },
          { path: "components", element: <LearningPage /> },
          { path: "profile", element: <ProfilePage /> },
          { path: "about", element: <AboutPage /> },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/dashboard" replace />,
    errorElement: <AppErrorBoundary />,
  },
]);