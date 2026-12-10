import React from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ children, adminOnly = false }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-2 border-[#C7754E] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium text-[#6C746F] dark:text-[#CBB89E] tracking-wide uppercase">
          Verifying Travel Passport...
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (adminOnly && user.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto my-16 p-8 editorial-panel rounded-3xl text-center space-y-4">
        <h2 className="font-editorial text-3xl font-semibold text-[#C7754E]">Access Restricted</h2>
        <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
          Administrator privileges are required to view the management portal.
        </p>
        <Link
          to="/dashboard"
          className="inline-block px-6 py-2.5 bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs rounded-full transition-colors"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
