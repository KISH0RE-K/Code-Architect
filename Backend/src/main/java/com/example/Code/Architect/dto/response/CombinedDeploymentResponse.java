package com.example.Code.Architect.dto.response;

public class CombinedDeploymentResponse {

    private boolean vercelSuccess;
    private String vercelError;
    private VercelDeploymentResponse vercel;

    private boolean renderSuccess;
    private String renderError;
    private RenderDeploymentResponse render;

    public CombinedDeploymentResponse() {}

    public boolean isVercelSuccess() { return vercelSuccess; }
    public void setVercelSuccess(boolean vercelSuccess) { this.vercelSuccess = vercelSuccess; }

    public String getVercelError() { return vercelError; }
    public void setVercelError(String vercelError) { this.vercelError = vercelError; }

    public VercelDeploymentResponse getVercel() { return vercel; }
    public void setVercel(VercelDeploymentResponse vercel) { this.vercel = vercel; }

    public boolean isRenderSuccess() { return renderSuccess; }
    public void setRenderSuccess(boolean renderSuccess) { this.renderSuccess = renderSuccess; }

    public String getRenderError() { return renderError; }
    public void setRenderError(String renderError) { this.renderError = renderError; }

    public RenderDeploymentResponse getRender() { return render; }
    public void setRender(RenderDeploymentResponse render) { this.render = render; }
}