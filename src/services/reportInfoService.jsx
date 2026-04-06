import axios from "axios";

const API_BASE_URL = `${process.env.REACT_APP_API_BASE_URL}/accessibility`;

export const fetchTopIssues = async (assessmentId) => {
  const res = await axios.get(
    `${API_BASE_URL}/report/${assessmentId}`
  );

  return (
    res.data?.overview?.metadata?.map(
      (item) => item.issue_title
    ) || []
  );
};
